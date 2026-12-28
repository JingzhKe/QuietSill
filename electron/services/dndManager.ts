import { app } from 'electron';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { DndStatus } from '../../src/types/workbench';
import { loadConfig } from '../config';
import { getWorkspacePaths } from '../workspace';

const execFileAsync = promisify(execFile);

interface PersistedDndState {
  active: boolean;
  mutedPids: number[];
  mutedApps: string[];
  updatedAt: string;
}

const PS_AUDIO_SCRIPT = `
param(
  [string]$Mode = "mute",
  [string]$TargetsCsv = "",
  [string]$ExcludePidsCsv = "",
  [string]$OnlyPidsCsv = ""
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;

namespace QuietSillWasapi {
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
  internal class MMDeviceEnumeratorComObject {}

  [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IMMDeviceEnumerator {
    [PreserveSig] int EnumAudioEndpoints(int dataFlow, int dwStateMask, out IMMDeviceCollection devices);
    [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
  }

  [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IMMDeviceCollection {
    [PreserveSig] int GetCount(out int numDevices);
    [PreserveSig] int Item(int deviceNumber, out IMMDevice device);
  }

  [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IMMDevice {
    [PreserveSig] int Activate(ref Guid iid, int dwClsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object interfacePointer);
  }

  [ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IAudioSessionManager2 {
    [PreserveSig] int GetAudioSessionControl(ref Guid audioSessionGuid, uint streamFlags, out IntPtr sessionControl);
    [PreserveSig] int GetSimpleAudioVolume(ref Guid audioSessionGuid, uint streamFlags, out IntPtr audioVolume);
    [PreserveSig] int GetSessionEnumerator(out IntPtr sessionEnumPtr);
  }

  [UnmanagedFunctionPointer(CallingConvention.StdCall)]
  internal delegate int GetCountDel(IntPtr self, out int count);

  [UnmanagedFunctionPointer(CallingConvention.StdCall)]
  internal delegate int GetSessionDel(IntPtr self, int index, [MarshalAs(UnmanagedType.IUnknown)] out object session);

  [ComImport, Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IAudioSessionControl2 {
    [PreserveSig] int GetState(out int state);
    [PreserveSig] int GetDisplayName([MarshalAs(UnmanagedType.LPWStr)] out string retVal);
    [PreserveSig] int SetDisplayName([MarshalAs(UnmanagedType.LPWStr)] string value, ref Guid eventContext);
    [PreserveSig] int GetIconPath([MarshalAs(UnmanagedType.LPWStr)] out string retVal);
    [PreserveSig] int SetIconPath([MarshalAs(UnmanagedType.LPWStr)] string value, ref Guid eventContext);
    [PreserveSig] int GetGroupingParam(out Guid retVal);
    [PreserveSig] int SetGroupingParam(ref Guid grouping, ref Guid eventContext);
    [PreserveSig] int RegisterAudioSessionNotification(IntPtr client);
    [PreserveSig] int UnregisterAudioSessionNotification(IntPtr client);
    [PreserveSig] int GetSessionIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string retVal);
    [PreserveSig] int GetSessionInstanceIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string retVal);
    [PreserveSig] int GetProcessId(out uint retVal);
    [PreserveSig] int IsSystemSoundsSession();
  }

  [ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface ISimpleAudioVolume {
    [PreserveSig] int SetMasterVolume(float level, ref Guid eventContext);
    [PreserveSig] int GetMasterVolume(out float level);
    [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool isMuted, ref Guid eventContext);
    [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool isMuted);
  }

  public static class Controller {
    private static List<IMMDevice> GetActiveRenderDevices() {
      var devices = new List<IMMDevice>();
      var enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
      try {
        IMMDeviceCollection col;
        if (enumerator.EnumAudioEndpoints(0, 1, out col) == 0 && col != null) {
          try {
            int count;
            col.GetCount(out count);
            for (int i = 0; i < count; i++) {
              IMMDevice d;
              if (col.Item(i, out d) == 0 && d != null) devices.Add(d);
            }
          } finally {
            Marshal.ReleaseComObject(col);
          }
        }
      } finally {
        Marshal.ReleaseComObject(enumerator);
      }
      return devices;
    }

    public static string SetMuteForTargets(string[] targets, int[] excludePids, bool mute, int[] onlyPids) {
      var targetSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
      foreach (var t in targets) if (!string.IsNullOrWhiteSpace(t)) targetSet.Add(t.Trim());
      var excludeSet = new HashSet<int>(excludePids);
      var onlySet = new HashSet<int>(onlyPids);
      var affected = new List<string>();
      var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

      Guid iidMgr = new Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F");
      Guid ctx = Guid.Empty;

      foreach (var device in GetActiveRenderDevices()) {
        object mgrObj = null;
        IntPtr pEnum = IntPtr.Zero;
        try {
          if (device.Activate(ref iidMgr, 23, IntPtr.Zero, out mgrObj) != 0 || mgrObj == null) continue;
          var mgr = (IAudioSessionManager2)mgrObj;
          if (mgr.GetSessionEnumerator(out pEnum) != 0 || pEnum == IntPtr.Zero) continue;

          IntPtr vtbl = Marshal.ReadIntPtr(pEnum);
          var getCount = (GetCountDel)Marshal.GetDelegateForFunctionPointer(Marshal.ReadIntPtr(vtbl, IntPtr.Size * 3), typeof(GetCountDel));
          var getSession = (GetSessionDel)Marshal.GetDelegateForFunctionPointer(Marshal.ReadIntPtr(vtbl, IntPtr.Size * 4), typeof(GetSessionDel));

          int count;
          if (getCount(pEnum, out count) != 0) continue;

          for (int i = 0; i < count; i++) {
            object sessObj = null;
            try {
              if (getSession(pEnum, i, out sessObj) != 0 || sessObj == null) continue;
              var ctrl2 = sessObj as IAudioSessionControl2;
              var vol = sessObj as ISimpleAudioVolume;
              if (ctrl2 == null || vol == null) continue;

              uint pidU;
              if (ctrl2.GetProcessId(out pidU) != 0) continue;
              int pid = (int)pidU;
              if (pid <= 0 || excludeSet.Contains(pid)) continue;

              string pname = "";
              try {
                using (var proc = Process.GetProcessById(pid)) {
                  pname = proc.ProcessName;
                }
              } catch {
                continue;
              }

              bool match = onlySet.Count > 0 ? onlySet.Contains(pid) : targetSet.Contains(pname);
              if (!match) continue;

              bool alreadyMuted;
              if (vol.GetMute(out alreadyMuted) != 0) continue;
              if (mute && !alreadyMuted) {
                vol.SetMute(true, ref ctx);
                string entry = pid + ":" + pname;
                if (seen.Add(entry)) affected.Add(entry);
              } else if (!mute && alreadyMuted) {
                vol.SetMute(false, ref ctx);
                string entry = pid + ":" + pname;
                if (seen.Add(entry)) affected.Add(entry);
              }
            } finally {
              if (sessObj != null) Marshal.ReleaseComObject(sessObj);
            }
          }
        } finally {
          if (pEnum != IntPtr.Zero) Marshal.Release(pEnum);
          if (mgrObj != null) Marshal.ReleaseComObject(mgrObj);
          Marshal.ReleaseComObject(device);
        }
      }
      return string.Join(",", affected);
    }
  }
}
'@

$targets = @()
if ($TargetsCsv) { $targets = $TargetsCsv.Split(',') | Where-Object { $_ -ne '' } }
$excludes = @()
if ($ExcludePidsCsv) { $excludes = $ExcludePidsCsv.Split(',') | Where-Object { $_ -match '^\\d+$' } | ForEach-Object { [int]$_ } }
$onlys = @()
if ($OnlyPidsCsv) { $onlys = $OnlyPidsCsv.Split(',') | Where-Object { $_ -match '^\\d+$' } | ForEach-Object { [int]$_ } }
$isMute = ($Mode -eq 'mute')

[QuietSillWasapi.Controller]::SetMuteForTargets([string[]]$targets, [int[]]$excludes, $isMute, [int[]]$onlys)
`;

export class DndManager {
  private active = false;
  private mutedPids: number[] = [];
  private mutedApps: string[] = [];
  private lastError: string | undefined;

  isSupported(): boolean {
    return process.platform === 'win32';
  }

  getStatus(): DndStatus {
    return {
      active: this.active,
      supported: this.isSupported(),
      mutedApps: [...this.mutedApps],
      lastError: this.lastError,
    };
  }

  private getStatePath(): string {
    return getWorkspacePaths().dndStateFile;
  }

  private ensureHelperScript(): string {
    const scriptPath = path.join(getWorkspacePaths().workbenchDir, 'dnd-wasapi.ps1');
    fs.writeFileSync(scriptPath, PS_AUDIO_SCRIPT, 'utf-8');
    return scriptPath;
  }

  private getOwnProcessTreePids(): number[] {
    const pids = new Set<number>([process.pid]);
    if (process.ppid > 0) pids.add(process.ppid);
    try {
      for (const m of app.getAppMetrics()) {
        if (m.pid > 0) pids.add(m.pid);
      }
    } catch {
      // ignore in test env
    }
    return Array.from(pids);
  }

  private persistState(): void {
    const state: PersistedDndState = {
      active: this.active,
      mutedPids: this.mutedPids,
      mutedApps: this.mutedApps,
      updatedAt: new Date().toISOString(),
    };
    try {
      fs.writeFileSync(this.getStatePath(), JSON.stringify(state, null, 2), 'utf-8');
    } catch {
      // ignore
    }
  }

  async recoverIfNeeded(): Promise<void> {
    if (!this.isSupported()) return;
    const file = this.getStatePath();
    if (!fs.existsSync(file)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf-8')) as PersistedDndState;
      if (parsed.active && parsed.mutedPids?.length > 0) {
        this.mutedPids = parsed.mutedPids;
        this.mutedApps = parsed.mutedApps ?? [];
        await this.setActive(false);
      }
    } catch {
      // ignore corrupted file
    }
  }

  async setActive(nextActive: boolean): Promise<DndStatus> {
    this.lastError = undefined;
    if (!this.isSupported()) {
      this.active = false;
      return this.getStatus();
    }

    const targets = loadConfig().dndTargets
      .map((t) => t.replace(/[^a-zA-Z0-9._-]/g, ''))
      .filter(Boolean);
    const excludePids = this.getOwnProcessTreePids();
    const scriptPath = this.ensureHelperScript();

    try {
      if (nextActive) {
        const { stdout } = await execFileAsync(
          'powershell.exe',
          [
            '-MTA',
            '-NoProfile',
            '-NonInteractive',
            '-ExecutionPolicy',
            'Bypass',
            '-File',
            scriptPath,
            '-Mode',
            'mute',
            '-TargetsCsv',
            targets.join(','),
            '-ExcludePidsCsv',
            excludePids.join(','),
          ],
          { timeout: 12000 }
        );
        const entries = stdout
          .trim()
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        this.mutedPids = [];
        this.mutedApps = [];
        for (const entry of entries) {
          const [pidStr, name] = entry.split(':');
          const pid = Number(pidStr);
          if (Number.isFinite(pid)) this.mutedPids.push(pid);
          if (name && !this.mutedApps.includes(name)) this.mutedApps.push(name);
        }
        this.active = true;
        this.persistState();
      } else {
        if (this.mutedPids.length > 0) {
          await execFileAsync(
            'powershell.exe',
            [
              '-MTA',
              '-NoProfile',
              '-NonInteractive',
              '-ExecutionPolicy',
              'Bypass',
              '-File',
              scriptPath,
              '-Mode',
              'unmute',
              '-ExcludePidsCsv',
              excludePids.join(','),
              '-OnlyPidsCsv',
              this.mutedPids.join(','),
            ],
            { timeout: 12000 }
          );
        }
        this.active = false;
        this.mutedPids = [];
        this.mutedApps = [];
        this.persistState();
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      // Keep error toast concise and readable
      const firstLine = raw.split(/\r?\n/).find((l) => l.trim().length > 0) ?? '系统音频接口调用失败';
      this.lastError = firstLine.length > 140 ? `${firstLine.slice(0, 140)}…` : firstLine;
      this.active = false;
      this.persistState();
    }

    return this.getStatus();
  }
}

export const dndManager = new DndManager();

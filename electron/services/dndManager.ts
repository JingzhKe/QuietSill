import { execFile } from 'node:child_process';
import fs from 'node:fs';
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

const PS_AUDIO_HELPER = `
Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;

namespace QuietSillAudio {
  [Guid("BCDE0395-E52F-467C-8E3D-C4579291692E"), ComImport]
  internal class MMDeviceEnumerator {}

  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IMMDeviceEnumerator {
    int NotImpl1();
    [PreserveSig]
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppDevice);
  }

  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IMMDevice {
    [PreserveSig]
    int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
  }

  [Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IAudioSessionManager2 {
    int NotImpl1();
    int NotImpl2();
    [PreserveSig]
    int GetSessionEnumerator(out IAudioSessionEnumerator SessionEnum);
  }

  [Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DDE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IAudioSessionEnumerator {
    [PreserveSig]
    int GetCount(out int SessionCount);
    [PreserveSig]
    int GetSession(int SessionCount, out IAudioSessionControl2 Session);
  }

  [Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IAudioSessionControl2 {
    int NotImpl0(); int NotImpl1(); int NotImpl2(); int NotImpl3();
    int NotImpl4(); int NotImpl5(); int NotImpl6(); int NotImpl7();
    int NotImpl8(); int NotImpl9(); int NotImpl10();
    [PreserveSig]
    int GetProcessId(out uint pRetVal);
  }

  [Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface ISimpleAudioVolume {
    [PreserveSig]
    int SetMasterVolume(float fLevel, ref Guid EventContext);
    [PreserveSig]
    int GetMasterVolume(out float pfLevel);
    [PreserveSig]
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, ref Guid EventContext);
    [PreserveSig]
    int GetMute([MarshalAs(UnmanagedType.Bool)] out bool pbMute);
  }

  public static class Controller {
    public static string SetMuteForTargets(string[] targets, int[] excludePids, bool mute, int[] onlyPids) {
      var targetSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
      foreach (var t in targets) if (!string.IsNullOrWhiteSpace(t)) targetSet.Add(t.Trim());
      var excludeSet = new HashSet<int>(excludePids);
      var onlySet = new HashSet<int>(onlyPids);
      var affected = new List<string>();

      var enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumerator());
      IMMDevice device;
      enumerator.GetDefaultAudioEndpoint(0, 1, out device);
      if (device == null) return "";

      Guid iid = typeof(IAudioSessionManager2).GUID;
      object mgrObj;
      device.Activate(ref iid, 23, IntPtr.Zero, out mgrObj);
      var mgr = mgrObj as IAudioSessionManager2;
      if (mgr == null) return "";

      IAudioSessionEnumerator sessionEnum;
      mgr.GetSessionEnumerator(out sessionEnum);
      int count;
      sessionEnum.GetCount(out count);
      Guid ctx = Guid.Empty;

      for (int i = 0; i < count; i++) {
        IAudioSessionControl2 ctrl;
        sessionEnum.GetSession(i, out ctrl);
        if (ctrl == null) continue;
        uint pidU;
        ctrl.GetProcessId(out pidU);
        int pid = (int)pidU;
        if (pid <= 0 || excludeSet.Contains(pid)) continue;

        string pname = "";
        try { pname = Process.GetProcessById(pid).ProcessName; } catch { continue; }

        bool match = onlySet.Count > 0 ? onlySet.Contains(pid) : targetSet.Contains(pname);
        if (!match) continue;

        var vol = ctrl as ISimpleAudioVolume;
        if (vol == null) continue;

        bool alreadyMuted;
        vol.GetMute(out alreadyMuted);
        if (mute && !alreadyMuted) {
          vol.SetMute(true, ref ctx);
          affected.Add(pid + ":" + pname);
        } else if (!mute && alreadyMuted) {
          vol.SetMute(false, ref ctx);
          affected.Add(pid + ":" + pname);
        }
      }
      return string.Join(",", affected);
    }
  }
}
"@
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

    const targets = loadConfig().dndTargets;
    const safeTargets = targets
      .map((t) => t.replace(/[^a-zA-Z0-9._-]/g, ''))
      .filter(Boolean);

    const excludePids = [process.pid, process.ppid].filter((n) => typeof n === 'number' && n > 0);

    try {
      if (nextActive) {
        const targetsPs = safeTargets.map((t) => `'${t}'`).join(',');
        const excludePs = excludePids.join(',');
        const script = `${PS_AUDIO_HELPER}
[QuietSillAudio.Controller]::SetMuteForTargets(@(${targetsPs}), @(${excludePs}), $true, @())`;
        const { stdout } = await execFileAsync(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
          { timeout: 10000 }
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
          const onlyPs = this.mutedPids.join(',');
          const excludePs = excludePids.join(',');
          const script = `${PS_AUDIO_HELPER}
[QuietSillAudio.Controller]::SetMuteForTargets(@(), @(${excludePs}), $false, @(${onlyPs}))`;
          await execFileAsync(
            'powershell.exe',
            ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
            { timeout: 10000 }
          );
        }
        this.active = false;
        this.mutedPids = [];
        this.mutedApps = [];
        this.persistState();
      }
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      this.active = nextActive ? false : false;
      this.persistState();
    }

    return this.getStatus();
  }
}

export const dndManager = new DndManager();

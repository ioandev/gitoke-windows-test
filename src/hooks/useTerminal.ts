import { useEffect, useRef, useState } from 'react';
import { listen, UnlistenFn } from '@tauri-apps/api/event';
import { terminalService } from '../services/terminalService';

interface UseTerminalOptions {
  cols: number;
  rows: number;
  cwd?: string;
  shell?: string;
  onData?: (data: string) => void;
  onExit?: () => void;
}

interface TerminalHandle {
  write: (data: string) => Promise<void>;
  resize: (cols: number, rows: number) => Promise<void>;
  kill: () => Promise<void>;
}

export function useTerminal(options: UseTerminalOptions): TerminalHandle | null {
  const [terminalId, setTerminalId] = useState<number | null>(null);
  const unlistenOutputRef = useRef<UnlistenFn | null>(null);
  const unlistenExitRef = useRef<UnlistenFn | null>(null);
  const optionsRef = useRef(options);

  // Update options ref when they change
  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  useEffect(() => {
    let mounted = true;

    async function spawnTerminal() {
      try {
        // Spawn PTY on backend
        const response = await terminalService.spawnTerminal({
          cols: optionsRef.current.cols,
          rows: optionsRef.current.rows,
          cwd: optionsRef.current.cwd,
          shell: optionsRef.current.shell,
        });

        if (!mounted) return;

        const id = response.id;
        setTerminalId(id);

        // Listen for output
        const unlistenOutput = await listen<{ id: number; data: string }>(
          'terminal-output',
          (event) => {
            console.log('Received terminal-output event:', event.payload);
            if (event.payload.id === id && optionsRef.current.onData) {
              console.log('Calling onData with:', event.payload.data.substring(0, 50));
              optionsRef.current.onData(event.payload.data);
            } else {
              console.log('Event ID mismatch or no onData callback', event.payload.id, id);
            }
          }
        );
        unlistenOutputRef.current = unlistenOutput;

        // Listen for exit
        const unlistenExit = await listen<{ id: number }>(
          'terminal-exit',
          (event) => {
            if (event.payload.id === id && optionsRef.current.onExit) {
              optionsRef.current.onExit();
            }
          }
        );
        unlistenExitRef.current = unlistenExit;
      } catch (error) {
        console.error('Failed to spawn terminal:', error);
      }
    }

    spawnTerminal();

    return () => {
      mounted = false;

      // Cleanup listeners
      if (unlistenOutputRef.current) {
        unlistenOutputRef.current();
      }
      if (unlistenExitRef.current) {
        unlistenExitRef.current();
      }

      // Kill terminal
      if (terminalId !== null) {
        terminalService.killTerminal(terminalId).catch(console.error);
      }
    };
  }, []); // Empty deps - spawn once on mount

  if (terminalId === null) {
    return null;
  }

  return {
    write: async (data: string) => {
      await terminalService.writeTerminal(terminalId, data);
    },
    resize: async (cols: number, rows: number) => {
      await terminalService.resizeTerminal(terminalId, cols, rows);
    },
    kill: async () => {
      await terminalService.killTerminal(terminalId);
    },
  };
}

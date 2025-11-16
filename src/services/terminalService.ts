import { invoke } from "@tauri-apps/api/core";

interface SpawnTerminalRequest {
  cols: number;
  rows: number;
  cwd?: string;
  shell?: string;
}

export const terminalService = {
  spawnTerminal: (request: SpawnTerminalRequest) =>
    invoke<{ id: number }>("spawn_terminal", { request }),

  writeTerminal: (id: number, inputData: string) =>
    invoke("write_terminal", { id, data: inputData }),

  resizeTerminal: (id: number, cols: number, rows: number) =>
    invoke("resize_terminal", { id, cols, rows }),

  killTerminal: (id: number) => invoke("kill_terminal", { id }),
};

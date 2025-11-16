import React, { useEffect, useState } from 'react';
import { gitService } from '../services/gitService';
import { Terminal } from './Terminal';
import { useVerticalResize } from '../hooks/useVerticalResize';
import { AvailableShell } from '../types';
import './TerminalPanel.css';

interface TerminalPanelProps {
  isOpen: boolean;
  onClose: () => void;
  repositoryPath?: string;
  embedded?: boolean; // When true, renders as embedded content without fixed positioning
  onTerminalReady?: (writeCommand: (cmd: string) => void) => void; // Callback to expose terminal write function
}

export const TerminalPanel: React.FC<TerminalPanelProps> = ({
  isOpen,
  onClose,
  repositoryPath,
  embedded = false,
  onTerminalReady,
}) => {
  const [availableShells, setAvailableShells] = useState<AvailableShell[]>([]);
  const [selectedShell, setSelectedShell] = useState<string | undefined>(undefined);
  const [terminalKey, setTerminalKey] = useState(0);
  const [terminalWriteFn, setTerminalWriteFn] = useState<((cmd: string) => void) | null>(null);

  // Notify parent when terminal is ready
  useEffect(() => {
    if (terminalWriteFn && onTerminalReady) {
      onTerminalReady(terminalWriteFn);
    }
  }, [terminalWriteFn, onTerminalReady]);

  const { height: panelHeight, handleResizeStart } = useVerticalResize({
    initialHeight: 30,
    minHeight: 15,
    maxHeight: 80,
  });

  // Load available shells on mount
  useEffect(() => {
    async function loadShells() {
      try {
        const shells = await gitService.getAvailableShells();
        setAvailableShells(shells);

        // Try to load the last used shell first
        const lastShell = await gitService.getLastShell();

        // Check if last shell is available
        const lastShellAvailable = lastShell && shells.find((s) => s.command === lastShell && s.available);

        if (lastShellAvailable) {
          setSelectedShell(lastShell);
        } else {
          // Fall back to first available shell
          const firstAvailable = shells.find((s) => s.available);
          if (firstAvailable) {
            setSelectedShell(firstAvailable.command);
          }
        }
      } catch (error) {
        console.error('Failed to load available shells:', error);
      }
    }

    if (isOpen) {
      loadShells();
    }
  }, [isOpen]);

  const handleShellChange = async (event: React.ChangeEvent<HTMLSelectElement>) => {
    const newShell = event.target.value;
    setSelectedShell(newShell);

    // Save the selected shell for next time
    try {
      await gitService.saveLastShell(newShell);
    } catch (error) {
      console.error('Failed to save last shell:', error);
    }

    // Restart terminal with new shell
    setTerminalKey((prev) => prev + 1);
  };

  if (!isOpen) return null;

  // Embedded version (for use in tabbed interface)
  if (embedded) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        {availableShells.length > 0 && (
          <div className="terminal-embedded-controls">
            <label htmlFor="terminal-shell-select" className="terminal-shell-label">
              Shell:
            </label>
            <select
              id="terminal-shell-select"
              className="terminal-shell-select"
              value={selectedShell || ''}
              onChange={handleShellChange}
            >
              {availableShells
                .filter((shell) => shell.available)
                .map((shell) => (
                  <option key={shell.command} value={shell.command}>
                    {shell.name}
                  </option>
                ))}
            </select>
          </div>
        )}
        <div className="terminal-embedded-content">
          {selectedShell && (
            <Terminal
              key={terminalKey}
              cwd={repositoryPath}
              shell={selectedShell}
              onReady={setTerminalWriteFn}
            />
          )}
        </div>
      </div>
    );
  }

  // Standalone version (original behavior)
  return (
    <div className="terminal-panel" style={{ height: `${panelHeight}vh` }}>
      <div className="resize-handle" onMouseDown={handleResizeStart}></div>
      <div className="terminal-panel-header">
        <div className="terminal-panel-header-left">
          <span className="terminal-panel-title">Terminal</span>
          {availableShells.length > 0 && (
            <select
              className="terminal-shell-select"
              value={selectedShell || ''}
              onChange={handleShellChange}
            >
              {availableShells
                .filter((shell) => shell.available)
                .map((shell) => (
                  <option key={shell.command} value={shell.command}>
                    {shell.name}
                  </option>
                ))}
            </select>
          )}
        </div>
        <button
          className="terminal-panel-close"
          onClick={onClose}
          title="Close Terminal"
        >
          ×
        </button>
      </div>
      <div className="terminal-panel-content">
        {selectedShell && (
          <Terminal
            key={terminalKey}
            cwd={repositoryPath}
            shell={selectedShell}
            onReady={setTerminalWriteFn}
          />
        )}
      </div>
    </div>
  );
};

import React, { useEffect, useRef } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { useTerminal } from '../hooks/useTerminal';
import '@xterm/xterm/css/xterm.css';

interface TerminalProps {
  cwd?: string;
  shell?: string;
  onExit?: () => void;
  onReady?: (writeCommand: (cmd: string) => void) => void; // Callback when terminal is ready
}

export const Terminal: React.FC<TerminalProps> = ({ cwd, shell, onExit, onReady }) => {
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<XTerm | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const [dimensions, setDimensions] = React.useState({ cols: 80, rows: 24 });
  const resizeRafRef = useRef<number | null>(null);

  // Initialize xterm.js
  useEffect(() => {
    if (!terminalRef.current) return;

    const term = new XTerm({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      theme: {
        background: '#1e1e1e',
        foreground: '#d4d4d4',
        cursor: '#ffffff',
        black: '#000000',
        red: '#cd3131',
        green: '#0dbc79',
        yellow: '#e5e510',
        blue: '#2472c8',
        magenta: '#bc3fbc',
        cyan: '#11a8cd',
        white: '#e5e5e5',
        brightBlack: '#666666',
        brightRed: '#f14c4c',
        brightGreen: '#23d18b',
        brightYellow: '#f5f543',
        brightBlue: '#3b8eea',
        brightMagenta: '#d670d6',
        brightCyan: '#29b8db',
        brightWhite: '#e5e5e5',
      },
      cols: 80,
      rows: 24,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);

    term.open(terminalRef.current);

    xtermRef.current = term;
    fitAddonRef.current = fitAddon;

    // Fit after opening with a slight delay to ensure DOM is ready
    const initialFit = () => {
      try {
        fitAddon.fit();
        setDimensions({ cols: term.cols, rows: term.rows });
      } catch (err) {
        console.error('Failed to fit terminal:', err);
      }
    };
    
    setTimeout(initialFit, 50);
    setTimeout(initialFit, 200); // Second attempt for slower renders

    // Handle resize with ResizeObserver
    const resizeObserver = new ResizeObserver(() => {
      // Cancel any pending animation frame
      if (resizeRafRef.current !== null) {
        cancelAnimationFrame(resizeRafRef.current);
      }
      
      // Use requestAnimationFrame for smooth, efficient updates
      resizeRafRef.current = requestAnimationFrame(() => {
        if (fitAddonRef.current && xtermRef.current) {
          try {
            const prevCols = term.cols;
            const prevRows = term.rows;
            
            fitAddon.fit();
            
            // Only update state if dimensions actually changed
            if (term.cols !== prevCols || term.rows !== prevRows) {
              setDimensions({ cols: term.cols, rows: term.rows });
            }
          } catch (err) {
            console.error('Failed to fit terminal on resize:', err);
          }
        }
        resizeRafRef.current = null;
      });
    });
    resizeObserver.observe(terminalRef.current);

    return () => {
      if (resizeRafRef.current !== null) {
        cancelAnimationFrame(resizeRafRef.current);
      }
      resizeObserver.disconnect();
      term.dispose();
    };
  }, []);

  // Connect to backend PTY
  const ptyHandle = useTerminal({
    cols: dimensions.cols,
    rows: dimensions.rows,
    cwd,
    shell,
    onData: (data) => {
      if (xtermRef.current) {
        xtermRef.current.write(data);
      }
    },
    onExit: () => {
      xtermRef.current?.write('\r\n\x1b[33m[Process exited]\x1b[0m\r\n');
      onExit?.();
    },
  });

  // Expose write function when terminal is ready
  useEffect(() => {
    if (ptyHandle && onReady) {
      const writeCommand = (cmd: string) => {
        ptyHandle.write(cmd);
      };
      onReady(writeCommand);
    }
  }, [ptyHandle, onReady]);

  // Handle user input
  useEffect(() => {
    if (!xtermRef.current || !ptyHandle) return;

    const disposable = xtermRef.current.onData((data) => {
      ptyHandle.write(data);
    });

    return () => {
      disposable.dispose();
    };
  }, [ptyHandle]);

  // Handle clipboard operations
  useEffect(() => {
    if (!xtermRef.current) return;

    const handleKeyDown = async (event: KeyboardEvent) => {
      const term = xtermRef.current;
      if (!term) return;

      // Copy: Ctrl+Shift+C or Cmd+C (Mac)
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key === 'C') {
        event.preventDefault();
        const selection = term.getSelection();
        if (selection) {
          try {
            await navigator.clipboard.writeText(selection);
          } catch (err) {
            console.error('Failed to copy to clipboard:', err);
          }
        }
      }

      // Paste: Ctrl+Shift+V or Cmd+V (Mac)
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key === 'V') {
        event.preventDefault();
        try {
          const text = await navigator.clipboard.readText();
          if (text && ptyHandle) {
            ptyHandle.write(text);
          }
        } catch (err) {
          console.error('Failed to paste from clipboard:', err);
        }
      }
    };

    const terminalElement = terminalRef.current;
    terminalElement?.addEventListener('keydown', handleKeyDown);

    return () => {
      terminalElement?.removeEventListener('keydown', handleKeyDown);
    };
  }, [ptyHandle]);

  // Handle resize - notify PTY when dimensions change
  useEffect(() => {
    if (!ptyHandle) return;

    // Notify PTY of new dimensions
    ptyHandle.resize(dimensions.cols, dimensions.rows);
  }, [ptyHandle, dimensions]);

  return (
    <div
      ref={terminalRef}
      style={{
        width: '100%',
        height: '100%',
        backgroundColor: '#1e1e1e',
        overflow: 'hidden',
      }}
    />
  );
};

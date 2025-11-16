import { GitCommit } from "../types";

interface GraphCellProps {
  commit: GitCommit;
  hashToCommit: Map<string, GitCommit>;
  maxColumns: number;
  activeColumns: Set<number>;
}

export function GraphCell({ commit, hashToCommit, maxColumns, activeColumns }: GraphCellProps) {
  const hasMultipleParents = commit.parents.length > 1;
  const hasBranch = commit.branches.length > 0;
  const column = commit.column;
  
  // Find parent columns using pre-computed map
  const parentColumns: number[] = commit.parents
    .map(parentHash => hashToCommit.get(parentHash)?.column)
    .filter((col): col is number => col !== undefined);

  return (
    <div className="graph-cell" style={{ width: `${maxColumns * 20 + 20}px` }}>
      <svg width="100%" height="40" style={{ display: 'block' }}>
        {/* Draw pass-through lines for other branches */}
        {Array.from(activeColumns).filter(col => col !== column).map(col => (
          <line
            key={`through-${col}`}
            x1={col * 20 + 10}
            y1={0}
            x2={col * 20 + 10}
            y2={40}
            stroke="#4a9eff"
            strokeWidth="2"
            opacity="0.3"
          />
        ))}

        {/* Draw line from top (from children) */}
        {commit.children.length > 0 && (
          <line
            x1={column * 20 + 10}
            y1={0}
            x2={column * 20 + 10}
            y2={20}
            stroke="#4a9eff"
            strokeWidth="2"
          />
        )}

        {/* Draw lines to parents */}
        {parentColumns.map((parentCol, idx) => {
          if (parentCol === column) {
            // Same column - straight line down
            return (
              <line
                key={`parent-${idx}`}
                x1={column * 20 + 10}
                y1={20}
                x2={column * 20 + 10}
                y2={40}
                stroke="#4a9eff"
                strokeWidth="2"
              />
            );
          } else {
            // Different column - diagonal line
            const isMerge = idx > 0;
            return (
              <line
                key={`parent-${idx}`}
                x1={column * 20 + 10}
                y1={20}
                x2={parentCol * 20 + 10}
                y2={40}
                stroke={isMerge ? "#ff922b" : "#51cf66"}
                strokeWidth="2"
              />
            );
          }
        })}

        {/* Draw the commit node */}
        <circle
          cx={column * 20 + 10}
          cy={20}
          r={hasBranch ? 6 : hasMultipleParents ? 6 : 5}
          fill={hasBranch ? '#51cf66' : hasMultipleParents ? '#ff922b' : '#4a9eff'}
          stroke={hasBranch ? '#51cf66' : hasMultipleParents ? '#ff922b' : '#4a9eff'}
          strokeWidth="2"
        />
      </svg>
    </div>
  );
}

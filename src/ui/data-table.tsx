import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Column = { label: string; align?: "left" | "right" };

/**
 * A dense table for the working areas. The first cell of each row is its header cell. One
 * rule under the head and none between rows; rows are told apart by spacing.
 */
export function DataTable({
  columns,
  rows,
  minWidth = "40rem",
}: {
  columns: Column[];
  rows: { key: string; cells: ReactNode[] }[];
  minWidth?: string;
}) {
  const alignment = (index: number) =>
    columns[index]?.align === "right" ? "text-right" : "text-left";
  return (
    <div className="overflow-x-auto">
      <table className="w-full" style={{ minWidth }}>
        <thead className="border-line-strong text-ink-soft border-b text-sm">
          <tr>
            {columns.map((column, index) => (
              <th
                key={column.label}
                scope="col"
                className={cn("py-3 pr-4 font-medium last:pr-0", alignment(index))}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="align-top">
              {row.cells.map((cell, index) =>
                index === 0 ? (
                  <th
                    key={index}
                    scope="row"
                    className={cn("py-3 pr-4 font-normal", alignment(index))}
                  >
                    {cell}
                  </th>
                ) : (
                  <td key={index} className={cn("py-3 pr-4 last:pr-0", alignment(index))}>
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

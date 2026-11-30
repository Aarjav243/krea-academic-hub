"use client";

import { useMemo, useState } from "react";
import { Pagination, Table } from "@instructure/ui";

export type Column<T> = { id: string; label: string; render: (row: T) => React.ReactNode; sortValue?: (row: T) => string | number };
type Props<T> = { caption: string; columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string | number; pageSize?: number };

// A Canvas-style table: click a heading to sort, pages of `pageSize` rows.
export default function SortableTable<T>({ caption, columns, rows, rowKey, pageSize = 20 }: Props<T>) {
  const [sort, setSort] = useState<{ id: string; dir: "ascending" | "descending" } | null>(null);
  const [page, setPage] = useState(0);
  const sorted = useMemo(() => {
    const col = columns.find((c) => c.id === sort?.id);
    if (!col?.sortValue) return rows;
    const v = col.sortValue;
    const out = [...rows].sort((a, b) => (v(a) < v(b) ? -1 : v(a) > v(b) ? 1 : 0));
    return sort!.dir === "ascending" ? out : out.reverse();
  }, [rows, columns, sort]);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const shown = sorted.slice(page * pageSize, (page + 1) * pageSize);
  return (
    <>
      <Table caption={caption}>
        <Table.Head>
          <Table.Row>
            {columns.map((c) => (
              <Table.ColHeader
                key={c.id}
                id={c.id}
                stackedSortByLabel={c.label}
                {...(c.sortValue ? { sortDirection: sort?.id === c.id ? sort.dir : "none", onRequestSort: () => { setPage(0); setSort({ id: c.id, dir: sort?.id === c.id && sort.dir === "ascending" ? "descending" : "ascending" }); } } : {})}
              >
                {c.label}
              </Table.ColHeader>
            ))}
          </Table.Row>
        </Table.Head>
        <Table.Body>
          {shown.map((r) => (
            <Table.Row key={rowKey(r)}>{columns.map((c) => <Table.Cell key={c.id}>{c.render(r)}</Table.Cell>)}</Table.Row>
          ))}
        </Table.Body>
      </Table>
      {pages > 1 && (
        <Pagination variant="compact" labelNext="Next page" labelPrev="Previous page" margin="small 0 0">
          {Array.from({ length: pages }, (_, i) => <Pagination.Page key={i} current={i === page} onClick={() => setPage(i)}>{i + 1}</Pagination.Page>)}
        </Pagination>
      )}
    </>
  );
}

import { Clipboard, computed, signal, type JSX } from "nsh";
import { DataTable, type DataTableColumn, type DataTableContextMenu, type DataTableRef, type DataTableSort, type DataTableStyles } from "nsh/base";
import { isAvailable, Menu } from "nsh/desktop";
import { accent, ink, line } from "./editors/Controls";
import type { Client, Flow } from "./client";

const columns = ([
  { key: "process", title: "进程", width: 116, minWidth: 76, grow: 2, fixed: true },
  { key: "pid", title: "PID", width: 69, minWidth: 48, align: "end" },
  { key: "protocol", title: "协议", width: 68, minWidth: 48 },
  { key: "target", title: "目标地址", width: 160, minWidth: 96, grow: 4 },
  { key: "rule", title: "命中规则", width: 103, minWidth: 74, grow: 1 },
  { key: "proxy", title: "代理名称", width: 103, minWidth: 76, grow: 1 },
  { key: "sent", title: "上传", width: 86, minWidth: 60, grow: 1, align: "end" },
  { key: "received", title: "下载", width: 86, minWidth: 60, grow: 1, align: "end" },
] satisfies DataTableColumn[]).map(column => ({ ...column, sortable: true }));

const styles: DataTableStyles = {
  root: { backgroundColor: "#FFFFFF", borderWidth: 0, borderRadius: 0 },
  header: { backgroundColor: "#FAFAFC", borderColor: line, borderBottomWidth: 1 },
  headerCell: { fontSize: 13, fontWeight: 500, color: "#5A6074", paddingHorizontal: 10, borderRightWidth: 0, borderColor: line },
  headerCellSorted: { color: accent, backgroundColor: "#F0F1FF" },
  resizeHandle: { backgroundColor: "#E9EBF1" },
  sortIndicator: { opacity: 0.54 },
  row: { backgroundColor: "#FFFFFF", borderWidth: 0 },
  rowOdd: { backgroundColor: "#FAFBFD" },
  rowHover: { backgroundColor: "#F4F5FB" },
  rowSelected: { backgroundColor: "#E8EBFF" },
  cell: { fontSize: 13, color: ink, paddingHorizontal: 10, fontVariant: "tabular-nums" },
  fixedEdge: { backgroundColor: "#ECEEF4" },
};

export function bytes(value: number) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let pos = 0;
  while (value >= 1024 && pos < units.length - 1) {
    value /= 1024;
    pos++;
  }
  return (pos ? value.toFixed(1) : String(value)) + " " + units[pos];
}

export function connection(c: Client, flow: Flow) {
  const active = c.active();
  const target = (flow.host.includes(":") ? "[" + flow.host + "]" : flow.host) + ":" + flow.port;
  const rule = active?.rules.find(r => r.id === flow.ruleId)?.name ?? "未识别规则";
  const proxy = active?.proxies.find(p => p.id === flow.proxyId)?.name ?? "未识别代理";
  return {
    flow, target, rule, proxy, process: flow.process, pid: flow.pid, protocol: flow.protocol,
    sent: bytes(flow.sent), received: bytes(flow.received),
  };
}

export type Connection = ReturnType<typeof connection>;

export function pathOf(r: Connection) {
  return [r.process, r.rule, r.proxy, r.target].join("  →  ");
}

export async function copyText(value: string, feedback: (text: string) => void) {
  try {
    const result = await Clipboard.writeText(value);
    feedback(result === "written" ? "已复制" : result === "requested" ? "已请求复制" : "无法写入剪贴板");
  } catch {
    feedback("无法写入剪贴板");
  }
}

function sortValue(item: Connection, key: string) {
  switch (key) {
    case "sent": return item.flow.sent;
    case "received": return item.flow.received;
    case "pid": return item.pid;
    case "protocol": return item.protocol;
    case "target": return item.target;
    case "rule": return item.rule;
    case "proxy": return item.proxy;
    default: return item.process;
  }
}

function ordered(rows: Connection[], sort: DataTableSort | null) {
  if (!sort) return rows;
  const direction = sort.direction === "descending" ? -1 : 1;
  return [...rows].sort((left, right) => {
    const a = sortValue(left, sort.key);
    const b = sortValue(right, sort.key);
    return (a < b ? -1 : a > b ? 1 : 0) * direction;
  });
}

export function ConnectionGrid(props: {
  rows: Connection[]; selected: string; select: (id: string) => void;
  empty: JSX.Element; feedback: (text: string) => void;
}) {
  let grid: DataTableRef | undefined;
  const sort = signal<DataTableSort | null>(null);
  const rows = computed(() => ordered(props.rows, sort()));
  const selection = computed(() => {
    const row = rows().findIndex(item => item.flow.id === props.selected);
    return row < 0 ? null : { row };
  });
  const data = computed(() => rows().map(({ process, pid, protocol, target, rule, proxy, sent, received }) =>
    ({ process, pid, protocol, target, rule, proxy, sent, received })));

  function sortColumn(column: number) {
    const key = columns[column]?.key;
    if (!key) return;
    const previous = sort();
    if (previous?.key !== key) sort.set({ key, direction: "ascending" });
    else if (previous.direction === "ascending") sort.set({ key, direction: "descending" });
    else sort.set(null);
  }

  async function context(e: DataTableContextMenu) {
    const entry = rows()[e.row ?? -1];
    try {
      if (!entry || !isAvailable) return;
      props.select(entry.flow.id);
      await Menu.popup([
        { label: "复制目标地址", onSelect: () => copyText(entry.target, props.feedback) },
        { label: "复制进程名", onSelect: () => copyText(entry.process, props.feedback) },
        { label: "复制连接路径", onSelect: () => copyText(pathOf(entry), props.feedback) },
      ], { x: e.x, y: e.y });
    } finally {
      grid?.clearMenuTarget();
    }
  }

  return (
    <DataTable ref={ref => { grid = ref; }} accessibilityLabel="连接表" style={{ flex: 1 }} styles={styles}
      columns={columns} data={data()} rowHeight={37} headerHeight={36} stripe fontSize={13}
      rowSelectable columnSelectable={false} resizableColumns movableColumns={false}
      selection={selection()} onSelectionChange={e => props.select(rows()[e.selection?.row ?? -1]?.flow.id ?? "")}
      sort={sort()} onColumnPress={e => sortColumn(e.column)} onSortChange={e => sort.set(e.sort)}
      onContextMenu={context} empty={props.empty} />
  );
}

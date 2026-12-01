/** Which problem is open right now, so the helper chat can talk about it. */
let openIncident: string | null = null;
export const setOpenIncident = (id: string | null) => {
  openIncident = id;
};
export const getOpenIncident = () => openIncident;

/** The visitor's last checked file, so the helper can answer questions about it. */
let checkedRun: string | null = null;
const listeners = new Set<() => void>();
export const setCheckedRun = (id: string | null) => {
  checkedRun = id;
  listeners.forEach((listener) => listener());
};
export const getCheckedRun = () => checkedRun;
export const onCheckedRun = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

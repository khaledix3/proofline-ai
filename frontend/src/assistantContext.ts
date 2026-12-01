/** Which problem is open right now, so the helper chat can talk about it. */
let openIncident: string | null = null;
export const setOpenIncident = (id: string | null) => {
  openIncident = id;
};
export const getOpenIncident = () => openIncident;

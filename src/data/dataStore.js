export const API_BASE_URL = process.env.REACT_APP_DATA_API_URL
  || `${window.location.protocol}//${window.location.hostname}:3001`;
const pendingSaves = new Map();

export const loadJsonData = async (resource) => {
  const response = await fetch(`${API_BASE_URL}/api/data/${resource}`);
  if (!response.ok) throw new Error(`Could not load ${resource} JSON data (${response.status})`);
  return response.json();
};

export const saveJsonData = (resource, data) => {
  const previousSave = pendingSaves.get(resource) || Promise.resolve();
  const nextSave = previousSave.catch(() => {}).then(async () => {
    const response = await fetch(`${API_BASE_URL}/api/data/${resource}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.error || `Could not save ${resource} JSON data (${response.status})`);
    }
    return response.json();
  });
  pendingSaves.set(resource, nextSave);
  return nextSave.finally(() => {
    if (pendingSaves.get(resource) === nextSave) pendingSaves.delete(resource);
  });
};

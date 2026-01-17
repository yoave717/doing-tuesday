const CLIENT_ID_KEY = 'tripswipe_client_id';

export function getClientId(): string {
  if (typeof window === 'undefined') {
    return '';
  }

  let clientId = localStorage.getItem(CLIENT_ID_KEY);

  if (!clientId) {
    clientId = crypto.randomUUID();
    localStorage.setItem(CLIENT_ID_KEY, clientId);
  }

  return clientId;
}

export function setClientId(id: string): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(CLIENT_ID_KEY, id);
  }
}

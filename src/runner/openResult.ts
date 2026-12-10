import { router } from 'expo-router';

/** Leave the check and show this session. The stack is Home, then this result. */
export function openResult(id: string): void {
  router.dismissAll();
  router.push(`/result/${id}`);
}

export function newRunEntry(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

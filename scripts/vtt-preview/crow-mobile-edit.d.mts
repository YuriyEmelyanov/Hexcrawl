export function bindCrowMobileEdit(form: HTMLFormElement): () => void;
export function syncCrowEditActions(form: HTMLFormElement, needsActions: boolean): boolean;
export function bindCrowEditActions(form: HTMLFormElement, needsActions: () => boolean): () => void;

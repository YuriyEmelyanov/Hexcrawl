export function bindCrowMobileEdit(form: HTMLFormElement, withSubmit?:boolean): () => void;
export function syncCrowEditActions(form: HTMLFormElement, needsActions: boolean): boolean;
export function bindCrowEditActions(form: HTMLFormElement, needsActions: () => boolean): () => void;
export function bindCrowCreateMenuLayout(menu: HTMLElement): () => void;

type CreationDraft<Payload> = {
  payload: Payload;
  sent: boolean;
  acknowledged: boolean;
  confirmed: boolean;
};

export class CreationRequest<Payload> {
  private scope: string | null = null;
  private draft: CreationDraft<Payload> | undefined;
  private saving = false;

  setScope(scope: string | null) {
    if (this.scope === scope) return;
    this.scope = scope;
    this.reset();
  }

  reset() {
    this.draft = undefined;
  }

  hasDraft(scope: string) {
    return this.scope === scope && this.draft !== undefined;
  }

  begin(scope: string, prepare: () => Payload) {
    if (this.scope !== scope || this.saving || this.draft?.confirmed) return;
    const draft = this.draft ??= { payload: prepare(), sent: false, acknowledged: false, confirmed: false };
    this.saving = true;
    const isCurrent = () => this.draft === draft;

    const saveAndConfirm = async <Result>(
      save: (payload: Payload) => Promise<unknown>,
      // null means absent from an authoritative list. undefined means the list could not be loaded.
      refresh: (payload: Payload) => Promise<Result | null | undefined>,
      { checkBeforeResend = false } = {},
    ): Promise<Result | null> => {
      if (!isCurrent()) return null;
      if (!draft.acknowledged) {
        if (draft.sent && checkBeforeResend) {
          const existing = await refresh(draft.payload);
          if (!isCurrent() || existing === undefined) return null;
          if (existing !== null) {
            draft.confirmed = true;
            return existing;
          }
        }
        draft.sent = true;
        await save(draft.payload);
        draft.acknowledged = true;
      }
      if (!isCurrent()) return null;
      const result = await refresh(draft.payload);
      if (!isCurrent() || result == null) return null;
      draft.confirmed = true;
      return result;
    };

    return { isCurrent, saveAndConfirm, finish: () => { this.saving = false; } };
  }
}

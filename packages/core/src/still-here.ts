// "Only if this is still the same request": a screen (or a dialog) is a place; whoever leaves it says so, and an answer that was asked for before that is not used on what is open now.
// What the server did is true all the same: the caller still reads the data again, it only says and moves nothing. Nothing is kept but a counter.
export interface Place {
  /** The person left: every request sent before this is for something that is gone. */
  leave(): void;
  /** Taken when a request is sent: true while the place it was sent from is still the open one. */
  ask(): () => boolean;
}

export function createPlace(): Place {
  let visit = 0;
  return {
    leave() { visit += 1; },
    ask() { const sentFrom = visit; return () => visit === sentFrom; },
  };
}

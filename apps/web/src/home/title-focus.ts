// Standard Home does not take focus on arrival. A screen that sends the person there without their asking (the review, for an address that is not theirs) asks for it once.
let asked = false;
export const askHomeTitleFocus = (): void => { asked = true; };
export const takeHomeTitleFocus = (): boolean => { const was = asked; asked = false; return was; };

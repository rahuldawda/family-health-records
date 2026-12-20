/** The text the system share sheet sends: the bare link, then a new line saying who the invite is for (B3, STORY-066 AC7). `t` is the app's translate function. */
export function inviteShareText(link: string, t: (key: string) => string): string {
  return [link, t('signin.invite.adultOnly')].join('\n');
}

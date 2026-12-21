// S5-B3, security R1.2 and R5.3: the offline store names its log events and codes at run time through its `log` port; the logger's registry rule wants string literals, so each registered pair is a literal call here.
// Only a code is ever logged: no card, name, date or key.
import { log } from './logger.ts';

export function offlineLog(event: string, fields?: { errorCode?: unknown }): void {
  switch (event) {
    case 'offline_store_unavailable': log('offline_store_unavailable', { errorCode: 'sqlcipher_missing' }); return;
    case 'offline_card_damaged': log('offline_card_damaged', { errorCode: 'card_invalid' }); return;
    case 'offline_store_damaged': log('offline_store_damaged', { errorCode: 'store_unreadable' }); return;
    case 'offline_store_opened': log('offline_store_opened'); return;
    case 'offline_store_created': log('offline_store_created'); return;
    case 'offline_wipe_done': log('offline_wipe_done'); return;
    case 'offline_wipe_failed': log('offline_wipe_failed'); return;
    default: void fields;
  }
}

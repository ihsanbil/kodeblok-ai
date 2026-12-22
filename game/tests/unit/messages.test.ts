import { describe, expect, it } from 'vitest';
import { messagesIn } from '../../src/project/messages';

describe('message names in a project', () => {
  it('finds "when I receive", message menus and text typed into old broadcasts', () => {
    const a = '<xml><block type="ev_recv"><field name="M">go &amp; run</field></block></xml>';
    const b =
      '<xml><block type="ct_send"><value name="T"><shadow type="ev_msgmenu"><field name="M">jump</field></shadow></value></block></xml>';
    const old =
      '<xml><block type="ct_sendwait" id="x"><value name="T"><shadow type="text"><field name="TEXT">old one</field></shadow></value></block></xml>';
    expect(messagesIn([a, b, old, ''], ['live']).sort()).toEqual(['go & run', 'jump', 'live', 'old one']);
  });
  it('ignores empty names', () => {
    expect(messagesIn(['<xml><block type="ev_recv"><field name="M"></field></block></xml>'])).toEqual([]);
  });
});

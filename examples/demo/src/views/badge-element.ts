import { Row, Text, Button, defineElement } from '@kanso/core';
import { WorkbenchModel } from '../models/workbench';

// Export a pure Kanso view as a standard Web Component (<kanso-badge-counter>)
export function registerKansoElements(): void {
  defineElement('kanso-badge-counter', () =>
    Row({ gap: 8, align: 'center' })
      .surface('panel')
      .padX(12)
      .padY(8)
      .children(
        Text('Web Component').tone('muted').font(12),
        Text(() => `共享计数: ${WorkbenchModel.count}`).bold().mono().font(13).tone('primary'),
        Button('+1').variant('primary').onPress(WorkbenchModel.inc)
      )
  );
}

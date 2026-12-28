import { Column, Text, Button } from '@kanso/core';
import { Header as Title, Subtitle, Details } from './index.js';

export function panel(read: () => string, click: () => void) {
  return Column(Title(), Subtitle(), Details(), Text(read), Button('Next').click(click));
}

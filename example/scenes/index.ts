import type { ComponentType } from 'react';

import { Chat } from './chat';
import { Commands } from './commands';
import { Form } from './form';
import { Notes } from './notes';
import { Playground } from './playground';
import { Practice } from './practice';
import { Search } from './search';
import type { IconName } from './ui';

export type Scene = {
  id: string;
  title: string;
  subtitle: string;
  icon: IconName;
  color: string;
  background: string;
  Component: ComponentType;
};

/** The demo apps, in the order of the home screen. */
export const SCENES: Scene[] = [
  {
    id: 'notes',
    title: 'Voice notes',
    subtitle: 'Dictate through pauses',
    icon: 'document-text',
    color: '#c8412b',
    background: '#fbf0d9',
    Component: Notes,
  },
  {
    id: 'search',
    title: 'Voice search',
    subtitle: 'One phrase, one await',
    icon: 'search',
    color: '#0f5c3f',
    background: '#dff1e5',
    Component: Search,
  },
  {
    id: 'chat',
    title: 'Hold to talk',
    subtitle: 'Hold, release, slide to cancel',
    icon: 'chatbubble-ellipses',
    color: '#2f5bea',
    background: '#e0e8ff',
    Component: Chat,
  },
  {
    id: 'commands',
    title: 'Voice commands',
    subtitle: 'Control a smart home',
    icon: 'bulb',
    color: '#c6f24e',
    background: '#23281b',
    Component: Commands,
  },
  {
    id: 'form',
    title: 'Hands-free form',
    subtitle: 'One question after the other',
    icon: 'create',
    color: '#5b2a6e',
    background: '#f1e0f6',
    Component: Form,
  },
  {
    id: 'practice',
    title: 'Pronunciation',
    subtitle: 'Words light up as you read',
    icon: 'school',
    color: '#e8590c',
    background: '#ffe8d6',
    Component: Practice,
  },
  {
    id: 'playground',
    title: 'Playground',
    subtitle: 'Every option, every event',
    icon: 'options',
    color: '#5ad1e6',
    background: '#152a34',
    Component: Playground,
  },
];

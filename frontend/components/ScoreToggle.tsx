import { translateWord } from '@/utils/utils';
import type { ScoreVisibility } from '@/utils/types';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import PillToggle, { PillToggleOption } from './PillToggle';

export const isScoreVisibility = (value: unknown): value is ScoreVisibility =>
  value === 'hide' || value === 'hide-favorites' || value === 'show';

type ScoreToggleProps =
  | {
      value: boolean;
      onValueChange: (value: boolean) => void;
      includeFavoriteMode?: false;
      style?: StyleProp<ViewStyle>;
    }
  | {
      value: ScoreVisibility;
      onValueChange: (value: ScoreVisibility) => void;
      includeFavoriteMode: true;
      style?: StyleProp<ViewStyle>;
    };

const binaryOptions: PillToggleOption<'hide' | 'show'>[] = [
  { key: 'hide', renderIcon: (color) => <Ionicons name="eye-off-outline" size={18} color={color} /> },
  { key: 'show', renderIcon: (color) => <Ionicons name="eye-outline" size={18} color={color} /> },
];

const favoriteOptions: PillToggleOption<ScoreVisibility>[] = [
  { key: 'hide', renderIcon: (color) => <Ionicons name="eye-off-outline" size={18} color={color} /> },
  {
    key: 'hide-favorites',
    renderIcon: (color) => (
      <View style={{ width: 22, height: 20, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="eye-off-outline" size={18} color={color} />
        <Ionicons name="star" size={9} color={color} style={{ position: 'absolute', right: -2, bottom: -1 }} />
      </View>
    ),
  },
  { key: 'show', renderIcon: (color) => <Ionicons name="eye-outline" size={18} color={color} /> },
];

export default function ScoreToggle(props: Readonly<ScoreToggleProps>) {
  const helperText = translateWord('scoreView');

  if (props.includeFavoriteMode) {
    return (
      <div title={helperText} style={{ display: 'inline-block' }}>
        <PillToggle
          value={props.value}
          onValueChange={props.onValueChange}
          options={favoriteOptions}
          style={props.style}
        />
      </div>
    );
  }

  return (
    <div title={helperText} style={{ display: 'inline-block' }}>
      <PillToggle
        value={props.value ? 'show' : 'hide'}
        onValueChange={(value) => props.onValueChange(value === 'show')}
        options={binaryOptions}
        style={props.style}
      />
    </div>
  );
}

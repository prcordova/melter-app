import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAppTheme, useThemedStyles } from '../../../contexts/ThemeContext';
import type { AppPalette } from '../../../theme/palettes';

const MAX_TAGS = 5;

function parseTags(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of (raw || '').split(/[,#]+/)) {
    const clean = part.trim().replace(/^#+/, '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= MAX_TAGS) break;
  }
  return result;
}

interface ProductTagsInputProps {
  label?: string;
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  helperText?: string;
  maxTags?: number;
}

export function ProductTagsInput({
  label = 'Tags',
  value,
  onChange,
  placeholder = 'Digite e use , ou #',
  helperText = 'Não obrigatórias. Máximo de 5 tags.',
  maxTags = MAX_TAGS,
}: ProductTagsInputProps) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [draft, setDraft] = useState('');

  const tags = parseTags(value).slice(0, maxTags);
  const atLimit = tags.length >= maxTags;

  const commitTokens = (raw: string) => {
    const pieces = raw.split(/[,#]+/);
    const next = [...tags];
    const seen = new Set(next.map((t) => t.toLowerCase()));

    for (const piece of pieces) {
      const clean = piece.trim().replace(/^#+/, '').trim();
      if (!clean) continue;
      if (next.length >= maxTags) break;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      next.push(clean);
    }

    if (next.length !== tags.length) {
      onChange(next.join(', '));
    }
  };

  const handleChangeText = (text: string) => {
    if (text.includes(',') || text.includes('#')) {
      const parts = text.split(/[,#]/);
      const remainder = parts.pop() ?? '';
      commitTokens(parts.join(','));
      setDraft(remainder.replace(/^#+/, ''));
      return;
    }
    setDraft(text);
  };

  const handleSubmit = () => {
    if (draft.trim()) {
      commitTokens(draft);
      setDraft('');
    }
  };

  const handleRemove = (index: number) => {
    onChange(tags.filter((_, i) => i !== index).join(', '));
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>
        {label} ({tags.length}/{maxTags})
      </Text>
      <View style={styles.box}>
        {tags.map((tag, index) => (
          <View key={`${tag}-${index}`} style={styles.chip}>
            <Text style={styles.chipText}>#{tag}</Text>
            <TouchableOpacity
              onPress={() => handleRemove(index)}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Ionicons name="close-circle" size={16} color={colors.text.secondary} />
            </TouchableOpacity>
          </View>
        ))}
        {!atLimit ? (
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={handleChangeText}
            onSubmitEditing={handleSubmit}
            onBlur={handleSubmit}
            placeholder={tags.length === 0 ? placeholder : 'Adicionar (, ou #)'}
            placeholderTextColor={colors.text.tertiary}
            returnKeyType="done"
          />
        ) : null}
      </View>
      {helperText ? (
        <Text style={styles.helperText}>
          {atLimit ? `Limite máximo de ${maxTags} tags atingido.` : helperText}
        </Text>
      ) : null}
    </View>
  );
}

const createStyles = (c: AppPalette) =>
  StyleSheet.create({
    container: {
      gap: 6,
      marginBottom: 14,
    },
    label: {
      fontSize: 13,
      fontWeight: '600',
      color: c.text.primary,
    },
    box: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 6,
      minHeight: 44,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.border.medium,
      backgroundColor: c.background.tertiary,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
      backgroundColor: c.background.paper,
      borderWidth: 1,
      borderColor: c.border.light,
    },
    chipText: {
      fontSize: 12,
      fontWeight: '600',
      color: c.text.primary,
    },
    input: {
      flex: 1,
      minWidth: 110,
      fontSize: 14,
      color: c.text.primary,
      paddingVertical: 4,
      paddingHorizontal: 2,
    },
    helperText: {
      fontSize: 12,
      color: c.text.secondary,
    },
  });

import { useRef, useState, type ComponentRef, type Ref } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { call, messageOf } from '@/api/client';
import { saveCredentials, wasRefused } from '@/api/session';
import { Icon } from '@/components/icon';
import { T } from '@/components/text';
import { Button, Notice } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { FONT, useTheme } from '@/theme';

function Field({ label, ...input }: { label: string; ref?: Ref<ComponentRef<typeof TextInput>> } & TextInputProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T v="small" color="muted">
        {label}
      </T>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        cursorColor={colors.accent}
        selectionColor={colors.borderStrong}
        {...input}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: focused ? colors.accent : colors.border }]}
      />
    </View>
  );
}

export function SignIn() {
  const { colors } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordField = useRef<ComponentRef<typeof TextInput>>(null);
  const ready = username.trim() !== '' && password !== '' && !busy;

  async function submit() {
    if (!ready) return;
    setBusy(true);
    setError(null);
    const as = { username: username.trim(), password: password.trim() };
    try {
      await call('/api/instruments', { as });
      haptic('confirm');
      saveCredentials(as);
    } catch (e) {
      haptic('reject');
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.page, { paddingTop: top + 48, paddingBottom: bottom + 24 }]}>
        <View style={[styles.mark, { backgroundColor: colors.accent }]}>
          <Icon name="account_balance_wallet" size={36} color={colors.onAccent} />
        </View>
        <View style={{ gap: 6 }}>
          <T v="title" accessibilityRole="header">
            Finance Monitor
          </T>
          <T color="muted">Entra con lo stesso nome e la stessa password che usi nel browser. Restano solo su questo telefono.</T>
        </View>
        {error ? (
          <Notice tone="error">{error}</Notice>
        ) : (
          wasRefused() && !busy && <Notice>Il server non accetta più la password salvata. Scrivila di nuovo.</Notice>
        )}
        <Field
          label="Nome"
          value={username}
          onChangeText={setUsername}
          autoComplete="username"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordField.current?.focus()}
        />
        <Field
          ref={passwordField}
          label="Password"
          value={password}
          onChangeText={setPassword}
          autoComplete="current-password"
          secureTextEntry
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
        />
        <Button primary label={busy ? 'Entro…' : 'Entra'} disabled={!ready} onPress={() => void submit()} />
        {busy && (
          <T v="small" color="muted" style={{ textAlign: 'center' }}>
            Se il server stava dormendo, ci vuole qualche secondo.
          </T>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: 24, gap: 20, width: '100%', maxWidth: 480, alignSelf: 'center' },
  mark: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 56, borderRadius: 18, borderWidth: 2, paddingHorizontal: 16, fontFamily: FONT, fontSize: 17, fontWeight: '500' },
});

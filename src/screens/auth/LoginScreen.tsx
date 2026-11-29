import { Ionicons } from '@expo/vector-icons';
import { Link } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, Spacing, palette } from '@/constants/theme';
import { validateEmail, validatePassword } from '@/data/validation';
import { loginUser, pesanErrorAuth } from '@/services/firebase/auth';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused] = useState<'email' | 'password' | null>(null);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async () => {
    const nextErrors = {
      email: validateEmail(email) ?? undefined,
      password: validatePassword(password) ?? undefined,
    };
    setErrors(nextErrors);
    setFormError(null);
    if (Object.values(nextErrors).some(Boolean)) return;

    setSubmitting(true);
    try {
      await loginUser(email, password);
    } catch (error) {
      setFormError(pesanErrorAuth(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        >
          <View style={styles.heading}>
            {/* <Image
              source={require('../../../assets/images/logo-sip.png')}
              style={styles.logoImage}
              resizeMode="contain"
              accessibilityLabel="Logo SIP!"
            /> */}
            <Text style={styles.logo}>SIP!</Text>
            <Text style={styles.subtitle}>Sistem Informasi Praktikum</Text>
          </View>

          <View style={styles.form}>
            <Text style={styles.title}>Halo lagi!</Text>
            <Text style={styles.description}>Masuk untuk melanjutkan ke akun Anda.</Text>

            <View style={styles.field}>
              <View style={[styles.inputWrap, focused === 'email' && styles.inputFocused, errors.email ? styles.inputError : undefined]}>
                <Ionicons name="mail-outline" size={20} color={colors.textMuted} />
                <TextInput
                  style={styles.input}
                  placeholder="nama@email.com"
                  placeholderTextColor={colors.textMuted}
                  accessibilityLabel="Email"
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  value={email}
                  onChangeText={setEmail}
                  editable={!submitting}
                  onFocus={() => setFocused('email')}
                  onBlur={() => setFocused(null)}
                />
              </View>
              {errors.email ? <Text style={styles.error}>{errors.email}</Text> : null}
            </View>

            <View style={styles.field}>
              <View style={[styles.inputWrap, focused === 'password' && styles.inputFocused, errors.password ? styles.inputError : undefined]}>
                <Ionicons name="lock-closed-outline" size={20} color={colors.textMuted} />
                <TextInput
                  style={styles.input}
                  placeholder="Masukkan password"
                  placeholderTextColor={colors.textMuted}
                  accessibilityLabel="Password"
                  secureTextEntry={!showPassword}
                  autoComplete="password"
                  value={password}
                  onChangeText={setPassword}
                  editable={!submitting}
                  onFocus={() => setFocused('password')}
                  onBlur={() => setFocused(null)}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  hitSlop={8}
                  onPress={() => setShowPassword((v) => !v)}
                >
                  <Ionicons
                    name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                    size={20}
                    color={colors.textMuted}
                  />
                </Pressable>
              </View>
              {errors.password ? <Text style={styles.error}>{errors.password}</Text> : null}
            </View>

            {formError ? <Text style={styles.error}>{formError}</Text> : null}

            <Pressable
              accessibilityRole="button"
              onPress={onSubmit}
              disabled={submitting}
              style={({ pressed }) => [
                styles.button,
                (pressed || submitting) && styles.buttonPressed,
              ]}
            >
              {submitting ? (
                <ActivityIndicator color={colors.surface} />
              ) : (
                <>
                  <Text style={styles.buttonText}>Masuk</Text>
                  <Ionicons name="arrow-forward" size={18} color={colors.surface} />
                </>
              )}
            </Pressable>

            <Text style={styles.switchText}>
              Belum punya akun? <Link href="/register" style={styles.link}>Daftar</Link>
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.text,
  },
  keyboard: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.four,
  },
  heading: {
    alignItems: 'center',
    marginBottom: Spacing.six,
  },
  logo: {
    color: colors.bg,
    fontSize: 42,
    fontWeight: '800',
  },
  logoImage: {
    width: 120,
    height: 120,
    marginBottom: Spacing.two,
  },
  subtitle: {
    color: colors.surface,
    fontSize: 14,
    marginTop: Spacing.one,
  },
  form: {
    gap: 14,
    padding: 22,
    borderRadius: 28,
    backgroundColor: colors.bg,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  title: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
  },
  description: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: Spacing.three,
    marginTop: -Spacing.two,
  },
  field: {
    gap: Spacing.one,
  },
  inputWrap: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 25,
    backgroundColor: colors.bg,
  },
  input: {
    flex: 1,
    paddingVertical: 12,
    color: colors.text,
    fontSize: 15,
  },
  inputFocused: {
    borderColor: palette.teal[40],
  },
  inputError: {
    borderColor: colors.primary,
  },
  error: {
    color: colors.primary,
    fontSize: 13,
    paddingHorizontal: Spacing.three,
  },
  button: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: Spacing.three,
    borderRadius: 26,
    backgroundColor: colors.primary,
    marginTop: Spacing.four,
  },
  buttonPressed: {
    opacity: 0.75,
  },
  buttonText: {
    color: colors.bg,
    fontSize: 16,
    fontWeight: '700',

  },
  switchText: {
    color: colors.textMuted,
    fontSize: 14,
    textAlign: 'center',
    marginBottom: Spacing.two,
  },
  link: {
    color: colors.primary,
    fontWeight: '700',
  },
});
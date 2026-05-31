import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, KeyboardAvoidingView } from 'react-native';
import { useAuth } from '../contexts/AuthContext';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [isRegister, setIsRegister] = useState(false);
  const { login, register, isLoading } = useAuth();

  const handleSubmit = async () => {
    if (!email || !password) { Alert.alert('提示', '请填写邮箱和密码'); return; }
    try {
      if (isRegister) await register(email, password, name || undefined);
      else await login(email, password);
    } catch (err: any) {
      Alert.alert('错误', err.response?.data?.error || '操作失败');
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior="padding">
      <View style={styles.card}>
        <Text style={styles.title}>美作</Text>
        <Text style={styles.subtitle}>AI叙事写作伴侣</Text>

        {isRegister && (
          <TextInput style={styles.input} placeholder="昵称（选填）" value={name} onChangeText={setName} />
        )}
        <TextInput style={styles.input} placeholder="邮箱" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
        <TextInput style={styles.input} placeholder="密码" value={password} onChangeText={setPassword} secureTextEntry />

        <TouchableOpacity style={styles.button} onPress={handleSubmit} disabled={isLoading}>
          {isLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{isRegister ? '注册' : '登录'}</Text>}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setIsRegister(!isRegister)}>
          <Text style={styles.switchText}>{isRegister ? '已有账号？登录' : '没有账号？注册'}</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FDF8F0', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: '#FFFCF5', borderRadius: 16, padding: 24, borderWidth: 1, borderColor: '#E8E0D0' },
  title: { fontSize: 32, fontWeight: '700', textAlign: 'center', color: '#C9A96E', marginBottom: 4 },
  subtitle: { fontSize: 14, textAlign: 'center', color: '#8A8378', marginBottom: 24 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E8E0D0', borderRadius: 8, padding: 12, fontSize: 16, marginBottom: 12 },
  button: { backgroundColor: '#C9A96E', borderRadius: 8, padding: 14, alignItems: 'center', marginTop: 8 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  switchText: { textAlign: 'center', color: '#C9A96E', marginTop: 16, fontSize: 14 },
});

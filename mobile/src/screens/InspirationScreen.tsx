import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, StyleSheet, Alert, KeyboardAvoidingView } from 'react-native';
import { inspirationAPI } from '../api/client';

export default function InspirationScreen({ route }: any) {
  const { projectId } = route.params;
  const [text, setText] = useState('');
  const [items, setItems] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const { data } = await inspirationAPI.list(projectId);
      setItems(data.inspirations?.filter((i: any) => i.status === 'collected') || []);
    } catch { }
  };

  useState(() => { load(); });

  const save = async () => {
    if (!text.trim()) return;
    setSaving(true);
    try {
      await inspirationAPI.create(projectId, { content: text.trim(), source: '移动端速记' });
      Alert.alert('成功', '灵感已保存');
      setText('');
      load();
    } catch { Alert.alert('错误', '保存失败'); }
    finally { setSaving(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior="padding">
      <View style={styles.inputRow}>
        <TextInput style={styles.input} value={text} onChangeText={setText} placeholder="记录灵感..." multiline />
        <TouchableOpacity style={styles.saveBtn} onPress={save} disabled={saving}>
          <Text style={styles.saveBtnText}>{saving ? '...' : '保存'}</Text>
        </TouchableOpacity>
      </View>

      <FlatList data={items} keyExtractor={(i) => i.id} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.cardText}>{item.content}</Text>
            <Text style={styles.cardDate}>{new Date(item.createdAt).toLocaleDateString('zh-CN')}</Text>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>暂无收藏的灵感</Text>}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FDF8F0' },
  inputRow: { padding: 16, borderBottomWidth: 1, borderColor: '#E8E0D0', backgroundColor: '#FFFCF5' },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E8E0D0', borderRadius: 8, padding: 12, fontSize: 15, minHeight: 80, textAlignVertical: 'top' },
  saveBtn: { backgroundColor: '#C9A96E', borderRadius: 8, padding: 10, alignItems: 'center', marginTop: 8 },
  saveBtnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  card: { backgroundColor: '#FFFCF5', borderRadius: 10, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: '#E8E0D0' },
  cardText: { fontSize: 14, color: '#3D3A35', lineHeight: 20 },
  cardDate: { fontSize: 11, color: '#8A8378', marginTop: 6 },
  empty: { textAlign: 'center', color: '#8A8378', marginTop: 40 },
});

import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { chaptersAPI, reviewAPI } from '../api/client';

export default function ChapterEditorScreen({ route, navigation }: any) {
  const { chapterId, title } = route.params;
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const saveTimer = useRef<any>();

  useEffect(() => {
    navigation.setOptions({ title });
    (async () => {
      try {
        const { data } = await chaptersAPI.get(chapterId);
        const raw = (data.chapter.content || '').replace(/<[^>]*>/g, '');
        setContent(raw);
      } catch { } finally { setLoading(false); }
    })();
  }, []);

  const autoSave = (text: string) => {
    setContent(text);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      setSaving(true);
      try {
        const html = text.split('\n').filter(Boolean).map((p) => `<p>${p}</p>`).join('\n');
        await chaptersAPI.update(chapterId, { content: html });
      } catch { } finally { setSaving(false); }
    }, 2000);
  };

  const handleReview = async () => {
    try {
      const { data } = await reviewAPI.review(chapterId);
      navigation.navigate('Review', { review: data });
    } catch (err: any) {
      Alert.alert('审查失败', err.response?.data?.error || '请重试');
    }
  };

  if (loading) return <ActivityIndicator style={{ marginTop: 40 }} />;

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <TouchableOpacity style={styles.toolBtn} onPress={handleReview}>
          <Text style={styles.toolBtnText}>🎯 品控</Text>
        </TouchableOpacity>
        <Text style={styles.saveHint}>{saving ? '保存中...' : '已自动保存'}</Text>
      </View>
      <ScrollView style={styles.editor}>
        <TextInput
          style={styles.input}
          value={content}
          onChangeText={autoSave}
          multiline
          placeholder="开始写作..."
          autoFocus
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFCF5' },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderBottomWidth: 1, borderColor: '#E8E0D0', backgroundColor: '#FDF8F0' },
  toolBtn: { backgroundColor: '#C9A96E', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  toolBtnText: { color: '#fff', fontSize: 13 },
  saveHint: { fontSize: 12, color: '#8A8378' },
  editor: { flex: 1, padding: 16 },
  input: { fontSize: 16, lineHeight: 26, color: '#3D3A35', textAlignVertical: 'top', minHeight: 400 },
});

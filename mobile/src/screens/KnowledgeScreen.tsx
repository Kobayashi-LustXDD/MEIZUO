import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, StyleSheet, KeyboardAvoidingView, ActivityIndicator } from 'react-native';
import { knowledgeAPI, knowledgeBaseAPI } from '../api/client';

export default function KnowledgeScreen({ route }: any) {
  const { projectId } = route.params;
  const [tab, setTab] = useState<'novel' | 'general'>('novel');
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const [loading, setLoading] = useState(false);

  const handleAsk = async () => {
    if (!question.trim() || loading) return;
    const q = question.trim();
    setQuestion('');
    setMessages((prev) => [...prev, { role: 'user', content: q }]);
    setLoading(true);
    try {
      const { data } = tab === 'novel'
        ? await knowledgeAPI.ask(projectId, q)
        : await knowledgeBaseAPI.query(q);
      setMessages((prev) => [...prev, { role: 'assistant', content: data.answer }]);
    } catch (err: any) {
      setMessages((prev) => [...prev, { role: 'assistant', content: err.response?.data?.error || '查询失败' }]);
    } finally { setLoading(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior="padding">
      <View style={styles.tabs}>
        <TouchableOpacity style={[styles.tab, tab === 'novel' && styles.activeTab]} onPress={() => { setTab('novel'); setMessages([]); }}>
          <Text style={[styles.tabText, tab === 'novel' && styles.activeTabText]}>📖 小说问答</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tab, tab === 'general' && styles.activeTab]} onPress={() => { setTab('general'); setMessages([]); }}>
          <Text style={[styles.tabText, tab === 'general' && styles.activeTabText]}>💡 常识查询</Text>
        </TouchableOpacity>
      </View>

      <FlatList data={messages} keyExtractor={(_, i) => String(i)} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}
        renderItem={({ item }) => (
          <View style={[styles.bubble, item.role === 'user' ? styles.userBubble : styles.aiBubble]}>
            <Text style={[styles.bubbleText, item.role === 'user' ? styles.userText : styles.aiText]}>{item.content}</Text>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>输入问题开始对话</Text>}
      />

      {loading && <ActivityIndicator style={{ padding: 8 }} />}

      <View style={styles.inputRow}>
        <TextInput style={styles.input} value={question} onChangeText={setQuestion} placeholder="输入问题..." onSubmitEditing={handleAsk} returnKeyType="send" />
        <TouchableOpacity style={styles.sendBtn} onPress={handleAsk} disabled={loading}><Text style={styles.sendText}>发送</Text></TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FDF8F0' },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderColor: '#E8E0D0' },
  tab: { flex: 1, padding: 12, alignItems: 'center' },
  activeTab: { borderBottomWidth: 2, borderColor: '#C9A96E' },
  tabText: { fontSize: 14, color: '#8A8378' },
  activeTabText: { color: '#C9A96E', fontWeight: '600' },
  bubble: { maxWidth: '85%', borderRadius: 12, padding: 12, marginBottom: 8 },
  userBubble: { alignSelf: 'flex-end', backgroundColor: '#C9A96E20' },
  aiBubble: { alignSelf: 'flex-start', backgroundColor: '#FFFCF5', borderWidth: 1, borderColor: '#E8E0D0' },
  bubbleText: { fontSize: 14, lineHeight: 20 },
  userText: { color: '#3D3A35' },
  aiText: { color: '#3D3A35' },
  inputRow: { flexDirection: 'row', padding: 12, gap: 8, borderTopWidth: 1, borderColor: '#E8E0D0', backgroundColor: '#FFFCF5' },
  input: { flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E8E0D0', borderRadius: 8, padding: 10, fontSize: 15 },
  sendBtn: { backgroundColor: '#C9A96E', borderRadius: 8, paddingHorizontal: 16, justifyContent: 'center' },
  sendText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  empty: { textAlign: 'center', color: '#8A8378', marginTop: 40 },
});

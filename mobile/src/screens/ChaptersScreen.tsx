import React, { useState, useEffect } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { chaptersAPI, inspirationAPI } from '../api/client';

export default function ChaptersScreen({ route, navigation }: any) {
  const { projectId, projectName } = route.params;
  const [chapters, setChapters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    navigation.setOptions({ title: projectName });
    (async () => {
      try {
        const { data } = await chaptersAPI.list(projectId);
        setChapters(data.chapters);
      } catch { } finally { setLoading(false); }
    })();
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <TouchableOpacity style={styles.toolBtn} onPress={() => navigation.navigate('Inspiration', { projectId })}>
          <Text style={styles.toolBtnText}>💡 速记</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.toolBtn} onPress={() => navigation.navigate('Characters', { projectId })}>
          <Text style={styles.toolBtnText}>👤 人物</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.toolBtn} onPress={() => navigation.navigate('Knowledge', { projectId })}>
          <Text style={styles.toolBtnText}>❓ 问答</Text>
        </TouchableOpacity>
      </View>

      {loading ? <ActivityIndicator style={{ marginTop: 40 }} /> : (
        <FlatList data={chapters} keyExtractor={(item) => item.id} contentContainerStyle={{ padding: 16 }}
          renderItem={({ item, index }) => (
            <TouchableOpacity style={styles.chapter} onPress={() => navigation.navigate('ChapterEditor', { chapterId: item.id, title: item.title, projectId })}>
              <Text style={styles.index}>{index + 1}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.meta}>{item.wordCount} 字 · {item.status === 'draft' ? '草稿' : item.status}</Text>
              </View>
              <Text style={styles.arrow}>›</Text>
            </TouchableOpacity>
          )}
          ListEmptyComponent={<Text style={styles.empty}>暂无章节</Text>}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FDF8F0' },
  toolbar: { flexDirection: 'row', gap: 8, padding: 12, borderBottomWidth: 1, borderColor: '#E8E0D0' },
  toolBtn: { backgroundColor: '#FFFCF5', borderWidth: 1, borderColor: '#E8E0D0', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  toolBtnText: { fontSize: 13, color: '#3D3A35' },
  chapter: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFCF5', borderRadius: 12, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: '#E8E0D0' },
  index: { width: 24, fontSize: 14, fontWeight: '700', color: '#C9A96E' },
  title: { fontSize: 16, fontWeight: '500', color: '#3D3A35' },
  meta: { fontSize: 12, color: '#8A8378', marginTop: 2 },
  arrow: { fontSize: 20, color: '#8A8378' },
  empty: { textAlign: 'center', color: '#8A8378', marginTop: 40 },
});

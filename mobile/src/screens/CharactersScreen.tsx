import React, { useState, useEffect } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { characterAPI, foreshadowingAPI } from '../api/client';

export default function CharactersScreen({ route }: any) {
  const { projectId } = route.params;
  const [characters, setCharacters] = useState<any[]>([]);
  const [foreshadowings, setForeshadowings] = useState<any[]>([]);
  const [tab, setTab] = useState<'characters' | 'foreshadowings'>('characters');
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [c, f] = await Promise.all([characterAPI.list(projectId), foreshadowingAPI.list(projectId)]);
        setCharacters(c.data.characters);
        setForeshadowings(f.data.foreshadowings);
      } catch { } finally { setLoading(false); }
    })();
  }, []);

  if (loading) return <ActivityIndicator style={{ marginTop: 40 }} />;

  return (
    <View style={styles.container}>
      <View style={styles.tabs}>
        <TouchableOpacity style={[styles.tab, tab === 'characters' && styles.activeTab]} onPress={() => setTab('characters')}>
          <Text style={[styles.tabText, tab === 'characters' && styles.activeTabText]}>人物 ({characters.length})</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tab, tab === 'foreshadowings' && styles.activeTab]} onPress={() => setTab('foreshadowings')}>
          <Text style={[styles.tabText, tab === 'foreshadowings' && styles.activeTabText]}>伏笔 ({foreshadowings.length})</Text>
        </TouchableOpacity>
      </View>

      <FlatList data={tab === 'characters' ? characters : foreshadowings} keyExtractor={(item) => item.id} contentContainerStyle={{ padding: 16 }}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} onPress={() => setExpandedId(expandedId === item.id ? null : item.id)}>
            <Text style={styles.cardTitle}>{item.name || item.title}</Text>
            {(item.description || item.traits) && <Text style={styles.cardDesc}>{item.description || item.traits}</Text>}
            {expandedId === item.id && (
              <View style={styles.expanded}>
                {item.arc && <Text style={styles.detail}>成长弧：{item.arc}</Text>}
                {item.age != null && <Text style={styles.detail}>年龄：{item.age}</Text>}
                {item.gender && <Text style={styles.detail}>性别：{item.gender}</Text>}
                {item.selectedText && <Text style={styles.detail}>原文："{item.selectedText}"</Text>}
              </View>
            )}
          </TouchableOpacity>
        )}
        ListEmptyComponent={<Text style={styles.empty}>暂无数据</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FDF8F0' },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderColor: '#E8E0D0' },
  tab: { flex: 1, padding: 12, alignItems: 'center' },
  activeTab: { borderBottomWidth: 2, borderColor: '#C9A96E' },
  tabText: { fontSize: 14, color: '#8A8378' },
  activeTabText: { color: '#C9A96E', fontWeight: '600' },
  card: { backgroundColor: '#FFFCF5', borderRadius: 10, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: '#E8E0D0' },
  cardTitle: { fontSize: 15, fontWeight: '600', color: '#3D3A35' },
  cardDesc: { fontSize: 13, color: '#8A8378', marginTop: 4 },
  expanded: { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderColor: '#E8E0D0' },
  detail: { fontSize: 12, color: '#3D3A35', marginTop: 4 },
  empty: { textAlign: 'center', color: '#8A8378', marginTop: 40 },
});

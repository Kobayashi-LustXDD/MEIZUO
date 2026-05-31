import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Alert, TextInput, Modal, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { projectsAPI } from '../api/client';
import { useAuth } from '../contexts/AuthContext';

export default function ProjectsScreen({ navigation }: any) {
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [newName, setNewName] = useState('');
  const { logout } = useAuth();

  const load = async () => {
    try {
      const { data } = await projectsAPI.list();
      setProjects(data.projects);
    } catch { } finally { setLoading(false); }
  };

  useFocusEffect(useCallback(() => { load(); }, []));

  const create = async () => {
    if (!newName.trim()) return;
    try {
      await projectsAPI.create(newName.trim());
      setShowModal(false);
      setNewName('');
      load();
    } catch (err: any) { Alert.alert('错误', err.response?.data?.error); }
  };

  const handleDelete = (id: string) => {
    Alert.alert('确认', '确定删除此项目？', [
      { text: '取消' },
      { text: '删除', style: 'destructive', onPress: async () => { await projectsAPI.delete(id); load(); } },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>我的项目</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity onPress={() => setShowModal(true)} style={styles.addBtn}><Text style={styles.addBtnText}>+ 新建</Text></TouchableOpacity>
          <TouchableOpacity onPress={logout} style={styles.logoutBtn}><Text style={styles.logoutText}>退出</Text></TouchableOpacity>
        </View>
      </View>

      {loading ? <ActivityIndicator style={{ marginTop: 40 }} /> : (
        <FlatList data={projects} keyExtractor={(item) => item.id} contentContainerStyle={{ padding: 16 }}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('Chapters', { projectId: item.id, projectName: item.name })} onLongPress={() => handleDelete(item.id)}>
              <Text style={styles.cardTitle}>{item.name}</Text>
              {item.description && <Text style={styles.cardDesc}>{item.description}</Text>}
              <Text style={styles.cardMeta}>{item.status === 'draft' ? '草稿' : item.status}</Text>
            </TouchableOpacity>
          )}
          ListEmptyComponent={<Text style={styles.empty}>暂无项目</Text>}
        />
      )}

      <Modal visible={showModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>新建项目</Text>
            <TextInput style={styles.modalInput} placeholder="项目名称" value={newName} onChangeText={setNewName} autoFocus />
            <View style={{ flexDirection: 'row', gap: 12, justifyContent: 'flex-end' }}>
              <TouchableOpacity onPress={() => setShowModal(false)}><Text style={{ color: '#8A8378', padding: 8 }}>取消</Text></TouchableOpacity>
              <TouchableOpacity onPress={create} style={styles.modalBtn}><Text style={{ color: '#fff' }}>创建</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FDF8F0' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderColor: '#E8E0D0', backgroundColor: '#FFFCF5' },
  headerTitle: { fontSize: 20, fontWeight: '700', color: '#3D3A35' },
  addBtn: { backgroundColor: '#C9A96E', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  addBtnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  logoutBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: '#E8E0D0' },
  logoutText: { color: '#8A8378', fontSize: 14 },
  card: { backgroundColor: '#FFFCF5', borderRadius: 12, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#E8E0D0' },
  cardTitle: { fontSize: 16, fontWeight: '600', color: '#3D3A35' },
  cardDesc: { fontSize: 13, color: '#8A8378', marginTop: 4 },
  cardMeta: { fontSize: 11, color: '#8A8378', marginTop: 8 },
  empty: { textAlign: 'center', color: '#8A8378', marginTop: 40 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 32 },
  modal: { backgroundColor: '#FFFCF5', borderRadius: 12, padding: 20, borderWidth: 1, borderColor: '#E8E0D0' },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#3D3A35', marginBottom: 16 },
  modalInput: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E8E0D0', borderRadius: 8, padding: 12, fontSize: 16, marginBottom: 16 },
  modalBtn: { backgroundColor: '#C9A96E', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
});

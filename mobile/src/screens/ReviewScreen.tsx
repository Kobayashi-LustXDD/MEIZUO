import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';

const SEV_COLORS: Record<string, string> = { high: '#DC2626', medium: '#D97706', low: '#2563EB' };
const SEV_LABELS: Record<string, string> = { high: '严重', medium: '中等', low: '轻微' };

export default function ReviewScreen({ route }: any) {
  const { review } = route.params;
  if (!review) return <View style={styles.container}><Text style={styles.empty}>无审查数据</Text></View>;

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      {/* Score */}
      <View style={styles.scoreCard}>
        <Text style={styles.scoreNumber}>{review.overallScore}</Text>
        <Text style={styles.scoreLabel}>/10 综合评分</Text>
        <Text style={styles.summary}>{review.summary}</Text>
      </View>

      {/* Hard issues */}
      <Text style={styles.sectionTitle}>硬伤清单 ({review.hardIssues?.length || 0})</Text>
      {(review.hardIssues || []).length === 0 ? (
        <Text style={styles.greenText}>未发现明显硬伤</Text>
      ) : (review.hardIssues || []).map((issue: any, i: number) => (
        <View key={i} style={styles.issueCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <View style={[styles.badge, { backgroundColor: SEV_COLORS[issue.severity] || '#888' }]}>
              <Text style={styles.badgeText}>{SEV_LABELS[issue.severity] || issue.severity}</Text>
            </View>
            <Text style={styles.issueType}>{issue.type}</Text>
          </View>
          <Text style={styles.issueDesc}>{issue.description}</Text>
          {issue.location ? <Text style={styles.issueLocation}>"{issue.location}"</Text> : null}
        </View>
      ))}

      {/* Soft evaluation */}
      <Text style={styles.sectionTitle}>软性评估</Text>
      {(review.softEvaluation || []).map((ev: any, i: number) => (
        <View key={i} style={styles.evalRow}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
            <Text style={styles.evalDim}>{ev.dimension}</Text>
            <Text style={styles.evalScore}>{ev.score}/10</Text>
          </View>
          <View style={styles.progressBg}>
            <View style={[styles.progressFill, { width: `${ev.score * 10}%` }]} />
          </View>
          <Text style={styles.evalComment}>{ev.comment}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FDF8F0' },
  scoreCard: { alignItems: 'center', backgroundColor: '#FFFCF5', borderRadius: 12, padding: 24, marginBottom: 16, borderWidth: 1, borderColor: '#E8E0D0' },
  scoreNumber: { fontSize: 48, fontWeight: '700', color: '#C9A96E' },
  scoreLabel: { fontSize: 13, color: '#8A8378', marginTop: 4 },
  summary: { fontSize: 14, color: '#3D3A35', textAlign: 'center', marginTop: 12, lineHeight: 20 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#3D3A35', marginTop: 16, marginBottom: 8 },
  greenText: { fontSize: 14, color: '#16A34A' },
  issueCard: { backgroundColor: '#FFFCF5', borderRadius: 8, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: '#E8E0D0' },
  badge: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '600' },
  issueType: { fontSize: 13, fontWeight: '600', color: '#3D3A35' },
  issueDesc: { fontSize: 13, color: '#8A8378', marginTop: 2 },
  issueLocation: { fontSize: 12, color: '#C9A96E', fontStyle: 'italic', marginTop: 4 },
  evalRow: { marginBottom: 12 },
  evalDim: { fontSize: 13, fontWeight: '600', color: '#3D3A35' },
  evalScore: { fontSize: 13, color: '#C9A96E', fontWeight: '700' },
  progressBg: { height: 6, backgroundColor: '#E8E0D0', borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#C9A96E', borderRadius: 3 },
  evalComment: { fontSize: 12, color: '#8A8378', marginTop: 4 },
  empty: { textAlign: 'center', marginTop: 40, color: '#8A8378' },
});

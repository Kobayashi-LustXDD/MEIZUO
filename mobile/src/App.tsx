import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import LoginScreen from './screens/LoginScreen';
import ProjectsScreen from './screens/ProjectsScreen';
import ChaptersScreen from './screens/ChaptersScreen';
import ChapterEditorScreen from './screens/ChapterEditorScreen';
import InspirationScreen from './screens/InspirationScreen';
import CharactersScreen from './screens/CharactersScreen';
import KnowledgeScreen from './screens/KnowledgeScreen';
import ReviewScreen from './screens/ReviewScreen';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const Stack = createNativeStackNavigator();

function AppNavigator() {
  const { token } = useAuth();

  return (
    <Stack.Navigator screenOptions={{ headerStyle: { backgroundColor: '#FDF8F0' }, headerTintColor: '#3D3A35' }}>
      {!token ? (
        <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
      ) : (
        <>
          <Stack.Screen name="Projects" component={ProjectsScreen} options={{ title: '美作', headerBackVisible: false }} />
          <Stack.Screen name="Chapters" component={ChaptersScreen} options={{ title: '章节目录' }} />
          <Stack.Screen name="ChapterEditor" component={ChapterEditorScreen} options={{ title: '编辑' }} />
          <Stack.Screen name="Inspiration" component={InspirationScreen} options={{ title: '灵感速记' }} />
          <Stack.Screen name="Characters" component={CharactersScreen} options={{ title: '人物速查' }} />
          <Stack.Screen name="Knowledge" component={KnowledgeScreen} options={{ title: '知识问答' }} />
          <Stack.Screen name="Review" component={ReviewScreen} options={{ title: '品控报告' }} />
        </>
      )}
    </Stack.Navigator>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <NavigationContainer>
          <AppNavigator />
          <StatusBar style="auto" />
        </NavigationContainer>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

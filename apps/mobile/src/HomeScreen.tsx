import { ScrollView, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { color, radius, space, type } from '@fhr/ui';

export function HomeScreen() {
  const { t } = useTranslation();
  const c = color[useColorScheme() === 'dark' ? 'dark' : 'light'];
  return (
    <ScrollView style={{ backgroundColor: c.surface }} contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" testID="home-title" style={[styles.title, { color: c.onSurface }]}>
        {t('home.title')}
      </Text>
      <Text style={[styles.body, { color: c.onSurfaceVariant }]}>{t('home.tagline')}</Text>
      <View style={[styles.card, { backgroundColor: c.surfaceContainer }]}>
        <Text testID="home-pages" style={[styles.body, { color: c.onSurface }]}>
          {t('common.pages', { count: 2 })}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], paddingTop: space[6], gap: space[4] },
  title: { fontSize: type.headline.size, lineHeight: type.headline.lineHeight, fontWeight: '700' },
  body: { fontSize: type.body.size, lineHeight: type.body.lineHeight },
  card: { padding: space[4], borderRadius: radius.md },
});

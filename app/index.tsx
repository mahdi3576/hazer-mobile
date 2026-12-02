import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform,
  Pressable, ScrollView, StyleSheet, Text, TextInput, View, Image
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as SecureStore from "expo-secure-store";
import * as Clipboard from "expo-clipboard";
import { useSQLiteContext } from "expo-sqlite";
import { SafeAreaView } from "react-native-safe-area-context";
import { askAI, type ChatTurn, type Provider } from "../src/ai";

type Message = ChatTurn & { id: number; created_at?: string };
type ThemeName = "Obsidian Aurora" | "Titanium Graphite" | "Arctic Platinum";

const themes: Record<ThemeName, { bg: string; panel: string; accent: string; text: string; muted: string }> = {
  "Obsidian Aurora": { bg: "#090D16", panel: "#111827", accent: "#58B8FF", text: "#F3F7FC", muted: "#8A9AAF" },
  "Titanium Graphite": { bg: "#111315", panel: "#1B1F23", accent: "#C4D0DC", text: "#F4F5F6", muted: "#929BA4" },
  "Arctic Platinum": { bg: "#EAF0F6", panel: "#FFFFFF", accent: "#2879C7", text: "#172334", muted: "#66788C" }
};

export default function Home() {
  const db = useSQLiteContext();
  const [provider, setProvider] = useState<Provider>("openai");
  const [model, setModel] = useState("gpt-6.2-sol");
  const [apiKey, setApiKey] = useState("");
  const [draftKey, setDraftKey] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [themeName, setThemeName] = useState<ThemeName>("Obsidian Aurora");
  const [image, setImage] = useState<{ uri: string; base64: string; mimeType: string } | null>(null);
  const theme = themes[themeName];

  useEffect(() => {
    (async () => {
      const savedProvider = await SecureStore.getItemAsync("hazer.provider");
      const savedModel = await SecureStore.getItemAsync("hazer.model");
      const savedKey = await SecureStore.getItemAsync(`hazer.key.${savedProvider || "openai"}`);
      if (savedProvider === "gemini" || savedProvider === "openai") setProvider(savedProvider);
      if (savedModel) setModel(savedModel);
      if (savedKey) setApiKey(savedKey);
      const rows = await db.getAllAsync<Message>("SELECT id, role, content, created_at FROM messages ORDER BY id ASC");
      setMessages(rows);
    })().catch(() => {});
  }, [db]);

  const modelHint = useMemo(() => provider === "openai" ? "gpt-6.2-sol" : "gemini-3.8-flash", [provider]);

  async function chooseProvider(next: Provider) {
    setProvider(next);
    const saved = await SecureStore.getItemAsync(`hazer.key.${next}`);
    setApiKey(saved || "");
    const nextModel = next === "openai" ? "gpt-6.2-sol" : "gemini-3.8-flash";
    setModel(nextModel);
    await SecureStore.setItemAsync("hazer.provider", next);
    await SecureStore.setItemAsync("hazer.model", nextModel);
  }

  async function saveSettings() {
    await SecureStore.setItemAsync(`hazer.key.${provider}`, draftKey.trim());
    await SecureStore.setItemAsync("hazer.provider", provider);
    await SecureStore.setItemAsync("hazer.model", model.trim() || modelHint);
    setApiKey(draftKey.trim());
    setModel(model.trim() || modelHint);
    setSettingsOpen(false);
    Alert.alert("ذخیره شد", "تنظیمات روی همین دستگاه ذخیره شدند.");
  }

  async function pickImage() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"], base64: true, quality: 0.82
    });
    if (!result.canceled && result.assets[0].base64) {
      setImage({
        uri: result.assets[0].uri,
        base64: result.assets[0].base64,
        mimeType: result.assets[0].mimeType || "image/jpeg"
      });
    }
  }

  async function sendMessage() {
    const prompt = input.trim();
    if ((!prompt && !image) || busy) return;
    if (!apiKey) {
      setDraftKey("");
      setSettingsOpen(true);
      Alert.alert("نیاز به API Key", "ابتدا کلید سرویس هوش مصنوعی را در تنظیمات وارد کن.");
      return;
    }
    const userText = prompt || "این تصویر را بررسی کن و توضیح بده.";
    const optimistic: Message = { id: Date.now(), role: "user", content: userText };
    const prior = messages.map(({ role, content }) => ({ role, content })) as ChatTurn[];
    const nextHistory = [...prior, { role: "user" as const, content: userText }];
    setMessages(current => [...current, optimistic]);
    setInput("");
    setBusy(true);
    const selectedImage = image;
    setImage(null);
    try {
      await db.runAsync("INSERT INTO messages (role, content) VALUES (?, ?)", "user", userText);
      const answer = await askAI({
        provider, apiKey, model, history: nextHistory,
        imageBase64: selectedImage?.base64, imageMimeType: selectedImage?.mimeType
      });
      await db.runAsync("INSERT INTO messages (role, content) VALUES (?, ?)", "assistant", answer);
      const rows = await db.getAllAsync<Message>("SELECT id, role, content, created_at FROM messages ORDER BY id ASC");
      setMessages(rows);
    } catch (error) {
      const message = error instanceof Error ? error.message : "خطای ناشناخته";
      Alert.alert("خطا در ارتباط", message);
      const rows = await db.getAllAsync<Message>("SELECT id, role, content, created_at FROM messages ORDER BY id ASC");
      setMessages(rows);
    } finally {
      setBusy(false);
    }
  }

  async function clearChat() {
    Alert.alert("پاک کردن گفتگو", "تمام پیام‌های ذخیره‌شده روی این دستگاه پاک شوند؟", [
      { text: "انصراف", style: "cancel" },
      { text: "پاک کن", style: "destructive", onPress: async () => {
        await db.runAsync("DELETE FROM messages");
        setMessages([]);
      }}
    ]);
  }

  const styles = makeStyles(theme);
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>HAZER<Text style={{ color: theme.accent }}>.</Text></Text>
            <Text style={styles.subtitle}>PRO ULTRA  ·  AI WORKSPACE</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable style={styles.iconButton} onPress={clearChat}><Text style={styles.iconText}>⌫</Text></Pressable>
            <Pressable style={styles.iconButton} onPress={() => { setDraftKey(apiKey); setSettingsOpen(true); }}><Text style={styles.iconText}>⚙</Text></Pressable>
          </View>
        </View>

        <View style={styles.providerBar}>
          <Pressable onPress={() => chooseProvider("openai")} style={[styles.providerChip, provider === "openai" && styles.activeChip]}>
            <Text style={[styles.chipText, provider === "openai" && styles.activeChipText]}>OPENAI</Text>
          </Pressable>
          <Pressable onPress={() => chooseProvider("gemini")} style={[styles.providerChip, provider === "gemini" && styles.activeChip]}>
            <Text style={[styles.chipText, provider === "gemini" && styles.activeChipText]}>GEMINI</Text>
          </Pressable>
          <Text style={styles.modelLabel}>{model}</Text>
        </View>

        {settingsOpen ? (
          <ScrollView style={styles.settings} contentContainerStyle={{ paddingBottom: 24 }}>
            <Text style={styles.sectionTitle}>تنظیمات HAZER</Text>
            <Text style={styles.label}>سرویس هوش مصنوعی</Text>
            <View style={styles.row}>
              <Pressable onPress={() => chooseProvider("openai")} style={[styles.choice, provider === "openai" && styles.choiceActive]}><Text style={styles.choiceText}>OpenAI</Text></Pressable>
              <Pressable onPress={() => chooseProvider("gemini")} style={[styles.choice, provider === "gemini" && styles.choiceActive]}><Text style={styles.choiceText}>Gemini</Text></Pressable>
            </View>
            <Text style={styles.label}>مدل</Text>
            <TextInput value={model} onChangeText={setModel} placeholder={modelHint} placeholderTextColor={theme.muted} style={styles.field} autoCapitalize="none" />
            <Text style={styles.label}>API Key</Text>
            <TextInput value={draftKey} onChangeText={setDraftKey} placeholder="کلید API را وارد کن" placeholderTextColor={theme.muted} style={styles.field} secureTextEntry autoCapitalize="none" />
            <Text style={styles.helper}>کلید به‌صورت محلی در SecureStore دستگاه ذخیره می‌شود. آن را در چت یا GitHub قرار نده.</Text>
            <Text style={styles.label}>پوسته ظاهری</Text>
            {(Object.keys(themes) as ThemeName[]).map(name => (
              <Pressable key={name} onPress={() => setThemeName(name)} style={[styles.themeChoice, themeName === name && styles.choiceActive]}>
                <View style={[styles.dot, { backgroundColor: themes[name].accent }]} /><Text style={styles.choiceText}>{name}</Text>
              </Pressable>
            ))}
            <Pressable style={styles.primaryButton} onPress={saveSettings}><Text style={styles.primaryText}>ذخیره تنظیمات</Text></Pressable>
            <Pressable style={styles.secondaryButton} onPress={() => setSettingsOpen(false)}><Text style={styles.secondaryText}>بازگشت به گفتگو</Text></Pressable>
          </ScrollView>
        ) : (
          <>
            <FlatList
              style={styles.flex}
              contentContainerStyle={styles.messageList}
              data={messages}
              keyExtractor={item => String(item.id)}
              ListEmptyComponent={
                <View style={styles.welcome}>
                  <View style={styles.orb}><Text style={styles.orbText}>H</Text></View>
                  <Text style={styles.welcomeTitle}>فراتر از یک دستیار ساده.</Text>
                  <Text style={styles.welcomeBody}>سؤالت را بپرس، تصویر بفرست و ایده‌هایت را به نتیجه تبدیل کن.</Text>
                  <View style={styles.suggestion}><Text style={styles.suggestionText}>«یک ایده را به برنامه‌ای عملی تبدیل کن»</Text></View>
                </View>
              }
              renderItem={({ item }) => (
                <View style={[styles.message, item.role === "user" ? styles.userMessage : styles.aiMessage]}>
                  <Text style={styles.messageRole}>{item.role === "user" ? "YOU" : "HAZER AI"}</Text>
                  <Text selectable style={styles.messageText}>{item.content}</Text>
                  {item.role === "assistant" && <Pressable onPress={() => Clipboard.setStringAsync(item.content)}><Text style={styles.copy}>کپی پاسخ</Text></Pressable>}
                </View>
              )}
            />
            {busy && <View style={styles.loading}><ActivityIndicator color={theme.accent} /><Text style={styles.loadingText}>HAZER در حال پردازش است…</Text></View>}
            {image && <View style={styles.imagePreview}><Image source={{ uri: image.uri }} style={styles.preview} /><Pressable onPress={() => setImage(null)}><Text style={styles.removeImage}>حذف تصویر ×</Text></Pressable></View>}
            <View style={styles.composer}>
              <Pressable style={styles.attachButton} onPress={pickImage}><Text style={styles.attachText}>＋</Text></Pressable>
              <TextInput
                value={input} onChangeText={setInput} placeholder="پیامت را بنویس…"
                placeholderTextColor={theme.muted} style={styles.input} multiline
                textAlign="right" writingDirection="rtl" editable={!busy}
              />
              <Pressable onPress={sendMessage} disabled={busy} style={[styles.sendButton, busy && { opacity: 0.5 }]}><Text style={styles.sendText}>↑</Text></Pressable>
            </View>
            <Text style={styles.privacy}>گفتگوها روی دستگاه ذخیره می‌شوند · پردازش هوش مصنوعی به سرویس انتخابی ارسال می‌شود</Text>
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function makeStyles(t: typeof themes[ThemeName]) {
  return StyleSheet.create({
    safe: { flex: 1 }, flex: { flex: 1 },
    header: { paddingHorizontal: 22, paddingTop: 12, paddingBottom: 18, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    brand: { color: t.text, fontSize: 27, fontWeight: "900", letterSpacing: 3 },
    subtitle: { color: t.muted, fontSize: 9, letterSpacing: 2, marginTop: 2 },
    headerActions: { flexDirection: "row", gap: 9 },
    iconButton: { width: 40, height: 40, borderRadius: 14, backgroundColor: t.panel, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: t.muted + "33" },
    iconText: { color: t.text, fontSize: 20 },
    providerBar: { marginHorizontal: 18, padding: 7, borderRadius: 16, backgroundColor: t.panel, flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 8 },
    providerChip: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 11 },
    activeChip: { backgroundColor: t.accent },
    chipText: { color: t.muted, fontSize: 10, fontWeight: "800", letterSpacing: 1 },
    activeChipText: { color: "#07111E" },
    modelLabel: { color: t.muted, fontSize: 10, marginLeft: "auto", marginRight: 8 },
    messageList: { paddingHorizontal: 17, paddingVertical: 18, flexGrow: 1, justifyContent: "flex-end" },
    welcome: { alignItems: "center", paddingHorizontal: 20, paddingBottom: 50 },
    orb: { width: 76, height: 76, borderRadius: 26, backgroundColor: t.panel, borderWidth: 1, borderColor: t.accent + "88", alignItems: "center", justifyContent: "center", marginBottom: 25 },
    orbText: { color: t.accent, fontSize: 42, fontWeight: "200" },
    welcomeTitle: { color: t.text, fontSize: 22, fontWeight: "800", textAlign: "center" },
    welcomeBody: { color: t.muted, fontSize: 13, lineHeight: 23, textAlign: "center", marginTop: 10 },
    suggestion: { borderWidth: 1, borderColor: t.accent + "55", backgroundColor: t.panel, borderRadius: 15, padding: 13, marginTop: 24 },
    suggestionText: { color: t.accent, fontSize: 12 },
    message: { maxWidth: "91%", padding: 15, borderRadius: 18, marginVertical: 7 },
    userMessage: { alignSelf: "flex-end", backgroundColor: t.accent + "22", borderWidth: 1, borderColor: t.accent + "66", borderBottomRightRadius: 5 },
    aiMessage: { alignSelf: "flex-start", backgroundColor: t.panel, borderWidth: 1, borderColor: t.muted + "22", borderBottomLeftRadius: 5 },
    messageRole: { color: t.accent, fontSize: 9, fontWeight: "900", letterSpacing: 1.5, marginBottom: 8 },
    messageText: { color: t.text, fontSize: 14, lineHeight: 23, textAlign: "right" },
    copy: { color: t.accent, fontSize: 11, marginTop: 12, textAlign: "right" },
    loading: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 9, padding: 10 },
    loadingText: { color: t.muted, fontSize: 11 },
    imagePreview: { marginHorizontal: 18, marginBottom: 8, flexDirection: "row", alignItems: "center", gap: 12 },
    preview: { width: 52, height: 52, borderRadius: 10 },
    removeImage: { color: t.accent, fontSize: 12 },
    composer: { marginHorizontal: 14, marginTop: 5, marginBottom: 4, padding: 7, borderRadius: 20, backgroundColor: t.panel, borderWidth: 1, borderColor: t.muted + "33", flexDirection: "row", alignItems: "flex-end", gap: 7 },
    attachButton: { width: 39, height: 39, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: t.bg },
    attachText: { color: t.accent, fontSize: 25 },
    input: { flex: 1, maxHeight: 110, minHeight: 40, color: t.text, paddingHorizontal: 8, paddingTop: 10, fontSize: 14 },
    sendButton: { width: 39, height: 39, borderRadius: 13, backgroundColor: t.accent, alignItems: "center", justifyContent: "center" },
    sendText: { color: "#06111F", fontSize: 25, fontWeight: "700" },
    privacy: { color: t.muted, fontSize: 9, textAlign: "center", paddingBottom: 5, paddingTop: 2 },
    settings: { paddingHorizontal: 20, paddingTop: 12 },
    sectionTitle: { color: t.text, fontSize: 21, fontWeight: "800", textAlign: "right", marginBottom: 20 },
    label: { color: t.text, fontSize: 12, fontWeight: "700", textAlign: "right", marginTop: 15, marginBottom: 8 },
    field: { backgroundColor: t.panel, borderRadius: 13, borderWidth: 1, borderColor: t.muted + "44", padding: 14, color: t.text, textAlign: "left" },
    helper: { color: t.muted, fontSize: 10, lineHeight: 18, textAlign: "right", marginTop: 7 },
    row: { flexDirection: "row", gap: 9 },
    choice: { flex: 1, padding: 13, borderRadius: 12, backgroundColor: t.panel, alignItems: "center", borderWidth: 1, borderColor: t.muted + "33" },
    choiceActive: { borderColor: t.accent, backgroundColor: t.accent + "22" },
    choiceText: { color: t.text, fontSize: 12, fontWeight: "700" },
    themeChoice: { flexDirection: "row", gap: 10, alignItems: "center", padding: 13, borderRadius: 12, backgroundColor: t.panel, borderWidth: 1, borderColor: t.muted + "33", marginBottom: 8 },
    dot: { width: 13, height: 13, borderRadius: 7 },
    primaryButton: { backgroundColor: t.accent, padding: 15, borderRadius: 14, alignItems: "center", marginTop: 22 },
    primaryText: { color: "#07111E", fontWeight: "900" },
    secondaryButton: { padding: 14, alignItems: "center", marginTop: 6 },
    secondaryText: { color: t.muted, fontWeight: "700" }
  });
}
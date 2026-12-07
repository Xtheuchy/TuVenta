import { Colors, FontSize, FontWeight, Radius, Spacing } from '@/constants/theme';
import { Card } from '@/src/components/ui/Card';
import { chatMessageRepository } from '@/src/database/repositories/chatMessageRepository';
import { aiService } from '@/src/services/aiService';
import { useDrawerStore } from '@/src/store/useDrawerStore';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';

interface Mensaje {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

const PREGUNTAS_SUGERIDAS = [
  { icon: 'insert-chart-outlined', label: 'Resumen de hoy', text: 'Dame el resumen de ventas del día de hoy y analízalo.' },
  { icon: 'warning-amber', label: 'Alertas de Stock', text: 'Analiza el stock de mis productos y dime cuáles tienen bajo inventario.' },
  { icon: 'emoji-events', label: 'Clientes Top', text: '¿Quiénes son mis 5 mejores clientes de este mes y cuánto gastaron?' },
  { icon: 'lightbulb-outline', label: 'Consejos de venta', text: 'Dame 3 sugerencias financieras para mejorar los ingresos del negocio.' },
] as const;

export default function AsistenteScreen() {
  const insets = useSafeAreaInsets();
  const openDrawer = useDrawerStore((state) => state.openDrawer);

  const [mensajes, setMensajes] = useState<Mensaje[]>([]);

  const [input, setInput] = useState('');
  const [cargando, setCargando] = useState(false);
  const [mostrarAjustes, setMostrarAjustes] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [verApiKey, setVerApiKey] = useState(false);
  const [modelo, setModelo] = useState('openai/gpt-oss-120b');

  const flatListRef = useRef<FlatList>(null);

  // Cargar API Key inicial y caché de mensajes de la base de datos del teléfono
  useEffect(() => {
    async function load() {
      const key = await aiService.getApiKey();
      if (key) {
        setApiKeyInput(key);
      }

      const model = await aiService.getModel();
      setModelo(model);

      const msgsDB = await chatMessageRepository.findAll();
      if (msgsDB && msgsDB.length > 0) {
        setMensajes(msgsDB.map(m => ({
          id: m.id.toString(),
          role: m.role,
          content: m.content
        })));
      } else {
        setMensajes([
          {
            id: 'welcome',
            role: 'assistant',
            content: '¡Hola! Soy Herogoen, tu copiloto de ventas y asistente inteligente, creado por XTheUchyX.\n\nEstoy aquí para ayudarte a vender más, crear discursos de venta irresistibles, convencer a tus clientes y analizar el rendimiento de tu negocio. También tengo acceso a tus ventas, productos, clientes y stock. ¿En qué te puedo apoyar hoy?'
          }
        ]);
      }
    }
    load();
  }, []);

  const [keyboardVisible, setKeyboardVisible] = useState(false);

  // Escuchar eventos de teclado para habilitar/deshabilitar KeyboardAvoidingView dinámicamente
  useEffect(() => {
    const showSubscription = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardVisible(true)
    );
    const hideSubscription = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardVisible(false)
    );
    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  const cambiarModelo = async (nuevoModelo: string) => {
    setModelo(nuevoModelo);
    await aiService.setModel(nuevoModelo);
  };

  const guardarApiKey = async () => {
    if (!apiKeyInput.trim()) {
      Alert.alert('Error', 'Por favor ingresa una clave de API válida.');
      return;
    }
    await aiService.setApiKey(apiKeyInput);
    Alert.alert('Guardado', 'La clave de API de Groq ha sido configurada correctamente.');
    setMostrarAjustes(false);
  };

  const enviarMensaje = async (texto: string) => {
    if (!texto.trim() || cargando) return;

    // Verificar si la clave de API está configurada
    const key = await aiService.getApiKey();
    if (!key) {
      Alert.alert(
        'API Key requerida',
        'Por favor, ingresa tu clave de API de Groq para poder conversar con el asistente. (Puedes obtener una gratis en console.groq.com)',
        [{ text: 'Configurar', onPress: () => setMostrarAjustes(true) }]
      );
      return;
    }

    const textoLimpio = texto.trim();

    // Guardar en la base de datos local (caché del teléfono)
    const userMsgId = await chatMessageRepository.create('user', textoLimpio);

    const nuevoMensajeUsuario: Mensaje = {
      id: userMsgId > 0 ? userMsgId.toString() : Date.now().toString(),
      role: 'user',
      content: textoLimpio,
    };

    setMensajes((prev) => {
      // Eliminar el mensaje de bienvenida si es la primera conversación real
      const filtered = prev.filter(m => m.id !== 'welcome');
      return [...filtered, nuevoMensajeUsuario];
    });

    setInput('');
    setCargando(true);

    // Auto-scroll al enviar
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);

    try {
      // Mapear historial al formato requerido por la API (filtrando bienvenida virtual)
      const historialFiltrado = mensajes.filter(m => m.id !== 'welcome');
      // Limitar el historial a los últimos 4 mensajes para controlar el consumo de tokens y evitar Rate Limits (TPM)
      const historialLimitado = historialFiltrado.slice(-4);
      const historialMapeado = historialLimitado.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      // Llamar al servicio de IA
      const respuesta = await aiService.enviarMensaje(historialMapeado, textoLimpio);

      // Guardar respuesta del asistente en la base de datos local
      const assistantMsgId = await chatMessageRepository.create('assistant', respuesta);

      const nuevoMensajeAsistente: Mensaje = {
        id: assistantMsgId > 0 ? assistantMsgId.toString() : (Date.now() + 1).toString(),
        role: 'assistant',
        content: respuesta,
      };

      setMensajes((prev) => [...prev, nuevoMensajeAsistente]);
    } catch (error: any) {
      console.error(error);
      const errorMsg = error.message || 'Ocurrió un error inesperado al conectar con el asistente.';

      const respuestaError = `Error: ${errorMsg}\n\nPor favor, verifica tu conexión o la clave de API en los ajustes.`;
      const errorMsgId = await chatMessageRepository.create('assistant', respuestaError);

      const nuevoMensajeError: Mensaje = {
        id: errorMsgId > 0 ? errorMsgId.toString() : (Date.now() + 1).toString(),
        role: 'assistant',
        content: respuestaError,
      };
      setMensajes((prev) => [...prev, nuevoMensajeError]);
    } finally {
      setCargando(false);
      // Auto-scroll al recibir respuesta
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  };

  const confirmarVaciarChat = () => {
    if (mensajes.length === 0 || (mensajes.length === 1 && mensajes[0].id === 'welcome')) return;

    Alert.alert(
      'Vaciar Conversación',
      '¿Seguro que deseas borrar todo el historial del chat de tu teléfono? Esta acción no se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Vaciar Chat',
          style: 'destructive',
          onPress: () => {
            chatMessageRepository.clearAll();
            setMensajes([
              {
                id: 'welcome',
                role: 'assistant',
                content: '¡Hola! Soy Herogoen, tu copiloto de ventas y asistente inteligente, creado por XTheUchyX.\n\nEstoy aquí para ayudarte a vender más, crear discursos de venta irresistibles, convencer a tus clientes y analizar el rendimiento de tu negocio. También tengo acceso a tus ventas, productos, clientes y stock. ¿En qué te puedo apoyar hoy?'
              }
            ]);
          }
        }
      ]
    );
  };

  const renderMessageItem = useCallback(({ item }: { readonly item: Mensaje }) => {
    const isUser = item.role === 'user';
    const isError = !isUser && item.content.startsWith('Error:');
    return (
      <View style={[styles.msgWrapper, isUser ? styles.msgUserWrapper : styles.msgAssistantWrapper]}>
        {!isUser && (
          <View style={[styles.avatar, isError && { backgroundColor: Colors.danger }]}>
            <MaterialIcons name={isError ? "error-outline" : "smart-toy"} size={18} color="#fff" />
          </View>
        )}
        <View style={[
          styles.bubble,
          isUser ? styles.bubbleUser : styles.bubbleAssistant,
          isError && { borderColor: Colors.dangerLight, borderWidth: 1 }
        ]}>
          <Text style={[
            styles.msgText,
            isUser ? styles.msgTextUser : styles.msgTextAssistant,
            isError && { color: Colors.danger }
          ]}>
            {item.content}
          </Text>
        </View>
      </View>
    );
  }, []);

  return (
    <Animated.View style={styles.root} entering={FadeIn.duration(200)}>
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      enabled={keyboardVisible}
      style={{ flex: 1 }}
    >
      {/* Cabecera */}
      <View style={[styles.header, { height: 60 + insets.top, paddingTop: insets.top }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
          <TouchableOpacity onPress={openDrawer} style={styles.menuBtn}>
            <MaterialIcons name="menu" size={26} color={Colors.textPrimary} />
          </TouchableOpacity>
          <View>
            <Text style={styles.headerTitle}>Asistente IA</Text>
            <Text style={styles.subtitle}>Copiloto de ventas</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
          {mensajes.length > 1 && (
            <TouchableOpacity
              onPress={confirmarVaciarChat}
              style={styles.clearBtn}
              activeOpacity={0.7}
            >
              <MaterialIcons name="delete-outline" size={22} color={Colors.dangerLight} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => setMostrarAjustes(!mostrarAjustes)}
            style={[styles.settingsBtn, mostrarAjustes && styles.settingsBtnActive]}
            activeOpacity={0.7}
          >
            <MaterialIcons name="settings" size={22} color={mostrarAjustes ? Colors.primary : Colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Panel de Ajustes de API Key */}
      {mostrarAjustes && (
        <Card style={styles.settingsCard}>
          <Text style={styles.settingsTitle}>Ajustes del Asistente</Text>
          <Text style={styles.settingsDesc}>
            Para utilizar el asistente se requiere una clave de API de Groq (Gratuita y de alta velocidad). Puedes obtener una en console.groq.com/keys
          </Text>

          <Text style={styles.settingsLabel}>Modelo de Inteligencia Artificial:</Text>
          <View style={styles.modelSelector}>
            <TouchableOpacity
              style={[styles.modelBtn, modelo === 'openai/gpt-oss-120b' && styles.modelBtnActive]}
              onPress={() => cambiarModelo('openai/gpt-oss-120b')}
              activeOpacity={0.7}
            >
              <Text style={[styles.modelBtnText, modelo === 'openai/gpt-oss-120b' && styles.modelBtnTextActive]}>
                GPT-OSS 120B (Recomendado)
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modelBtn, modelo === 'qwen/qwen3.6-27b' && styles.modelBtnActive]}
              onPress={() => cambiarModelo('qwen/qwen3.6-27b')}
              activeOpacity={0.7}
            >
              <Text style={[styles.modelBtnText, modelo === 'qwen/qwen3.6-27b' && styles.modelBtnTextActive]}>
                Qwen 3.6 27B
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.settingsLabel}>Clave de API de Groq:</Text>
          <View style={styles.inputContainer}>
            <TextInput
              placeholder="gsk_..."
              value={apiKeyInput}
              onChangeText={setApiKeyInput}
              secureTextEntry={!verApiKey}
              style={[styles.settingsInput, { paddingRight: 40 }]}
              placeholderTextColor={Colors.textMuted}
            />
            <TouchableOpacity
              onPress={() => setVerApiKey(!verApiKey)}
              style={styles.eyeBtn}
              activeOpacity={0.7}
            >
              <MaterialIcons
                name={verApiKey ? 'visibility' : 'visibility-off'}
                size={20}
                color={Colors.textSecondary}
              />
            </TouchableOpacity>
          </View>
          <View style={styles.settingsActions}>
            <TouchableOpacity
              style={styles.btnSecondary}
              onPress={() => {
                setApiKeyInput('');
                aiService.removeApiKey();
                Alert.alert('Clave eliminada', 'Se ha borrado la clave de API.');
              }}
            >
              <Text style={styles.btnSecondaryText}>Limpiar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.btnPrimary} onPress={guardarApiKey}>
              <Text style={styles.btnPrimaryText}>Guardar Clave</Text>
            </TouchableOpacity>
          </View>
        </Card>
      )}

      {/* Lista de Mensajes */}
      <FlatList
        ref={flatListRef}
        data={mensajes}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.chatList, { paddingBottom: Spacing.md }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
        renderItem={renderMessageItem}
        ListFooterComponent={
          cargando ? (
            <View style={styles.thinkingContainer}>
              <View style={styles.avatar}>
                <MaterialIcons name="smart-toy" size={18} color="#fff" />
              </View>
              <View style={styles.thinkingBubble}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={styles.thinkingText}>Analizando base de datos...</Text>
              </View>
            </View>
          ) : null
        }
      />

      {/* Sugerencias Rápidas */}
      {mensajes.length === 1 && !cargando && (
        <View style={styles.suggestionsContainer}>
          <Text style={styles.suggestionsTitle}>Prueba preguntando:</Text>
          <View style={styles.suggestionsGrid}>
            {PREGUNTAS_SUGERIDAS.map((item) => (
              <TouchableOpacity
                key={item.label}
                style={[styles.suggestionTag, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}
                onPress={() => enviarMensaje(item.text)}
                activeOpacity={0.7}
              >
                <MaterialIcons name={item.icon} size={15} color={Colors.primary} />
                <Text style={styles.suggestionText}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {/* Entrada de Texto */}
      <View style={styles.inputBar}>
        <TextInput
          placeholder="Pregúntame sobre tus ventas, stock..."
          value={input}
          onChangeText={setInput}
          style={styles.textInput}
          multiline
          maxLength={500}
          placeholderTextColor={Colors.textMuted}
        />
        <TouchableOpacity
          style={[styles.sendBtn, (!input.trim() || cargando) && styles.sendBtnDisabled]}
          onPress={() => enviarMensaje(input)}
          disabled={!input.trim() || cargando}
        >
          <MaterialIcons name="send" size={20} color="#fff" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.bgCard,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  menuBtn: {
    paddingVertical: 4,
    paddingRight: 4,
  },
  headerTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  subtitle: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginTop: 2,
  },
  settingsBtn: {
    padding: Spacing.xs,
    borderRadius: Radius.full,
    backgroundColor: Colors.bgInput,
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  settingsBtnActive: {
    backgroundColor: Colors.bgHighlight,
  },
  clearBtn: {
    padding: Spacing.xs,
    borderRadius: Radius.full,
    backgroundColor: Colors.bgInput,
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Ajustes Card
  settingsCard: {
    margin: Spacing.md,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  settingsTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  settingsDesc: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    lineHeight: 16,
  },
  settingsLabel: {
    fontSize: FontSize.xs + 1,
    fontWeight: FontWeight.bold,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  modelSelector: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginVertical: Spacing.xs,
  },
  modelBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    backgroundColor: Colors.bgInput,
  },
  modelBtnActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.bgHighlight,
  },
  modelBtnText: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    fontWeight: FontWeight.medium,
  },
  modelBtnTextActive: {
    color: Colors.primary,
    fontWeight: FontWeight.bold,
  },
  inputContainer: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  settingsInput: {
    flex: 1,
    backgroundColor: Colors.bgInput,
    borderColor: Colors.border,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingVertical: 8,
    paddingHorizontal: Spacing.md,
    color: Colors.textPrimary,
    fontSize: FontSize.sm,
  },
  eyeBtn: {
    position: 'absolute',
    right: 12,
    height: '100%',
    justifyContent: 'center',
  },
  settingsActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
  },
  btnSecondary: {
    paddingVertical: 8,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.sm,
    backgroundColor: Colors.bgInput,
  },
  btnSecondaryText: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
  },
  btnPrimary: {
    paddingVertical: 8,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.sm,
    backgroundColor: Colors.primary,
  },
  btnPrimaryText: {
    color: '#fff',
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
  },

  // Lista de Chat
  chatList: {
    padding: Spacing.md,
    gap: Spacing.md,
  },
  msgWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
    maxWidth: '85%',
  },
  msgUserWrapper: {
    alignSelf: 'flex-end',
    justifyContent: 'flex-end',
  },
  msgAssistantWrapper: {
    alignSelf: 'flex-start',
    justifyContent: 'flex-start',
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bubble: {
    borderRadius: Radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    shadowColor: Colors.textPrimary,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  bubbleUser: {
    backgroundColor: Colors.primary,
    borderBottomRightRadius: Radius.sm,
  },
  bubbleAssistant: {
    backgroundColor: Colors.bgCard,
    borderBottomLeftRadius: Radius.sm,
  },
  msgText: {
    fontSize: FontSize.md - 1,
    lineHeight: 20,
  },
  msgTextUser: {
    color: '#fff',
  },
  msgTextAssistant: {
    color: Colors.textPrimary,
  },

  // Indicador de "Pensando..."
  thinkingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    alignSelf: 'flex-start',
    marginTop: Spacing.xs,
  },
  thinkingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.lg,
    borderBottomLeftRadius: Radius.sm,
    paddingHorizontal: 14,
    paddingVertical: 10,
    elevation: 1,
  },
  thinkingText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    fontStyle: 'italic',
  },

  // Sugerencias
  suggestionsContainer: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
    gap: Spacing.xs,
  },
  suggestionsTitle: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    fontWeight: FontWeight.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginLeft: 4,
  },
  suggestionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: 2,
  },
  suggestionTag: {
    backgroundColor: Colors.bgHighlight,
    borderRadius: Radius.full,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(21, 101, 192, 0.15)',
  },
  suggestionText: {
    color: Colors.primary,
    fontSize: FontSize.sm - 1,
    fontWeight: FontWeight.medium,
  },

  // Barra de entrada
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.bgCard,
  },
  textInput: {
    flex: 1,
    backgroundColor: Colors.bgInput,
    borderRadius: Radius.xl,
    paddingHorizontal: 16,
    paddingVertical: 10,
    maxHeight: 100,
    fontSize: FontSize.md - 1,
    color: Colors.textPrimary,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: Colors.textMuted,
    opacity: 0.6,
  },
});

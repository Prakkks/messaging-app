/**
 * VideoPlayerModal.tsx — Full-Screen Universal Video Player
 * ─────────────────────────────────────────────────────────────────────────────
 * Plays uploaded mp4/mov video attachments using expo-video.
 * Supports fullscreen, picture-in-picture, timeline controls, and saving to device.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  StyleSheet,
  Dimensions,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useVideoPlayer, VideoView } from 'expo-video';
import { savePhotoToDevice } from '../../utils/mediaSave';
import { colors } from '../../theme/index';

export interface VideoPlayerModalProps {
  visible: boolean;
  videoUrl?: string | null;
  title?: string;
  onClose: () => void;
}

function VideoPlayerContent({
  videoUrl,
  title,
  onClose,
}: {
  videoUrl: string;
  title?: string;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const player = useVideoPlayer(videoUrl, (p) => {
    p.loop = true;
    p.play();
  });

  const handleSaveVideo = async () => {
    setIsSaving(true);
    try {
      const res = await savePhotoToDevice(videoUrl);
      if (res.success) {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
        Alert.alert('Video Saved', res.message);
      } else {
        Alert.alert('Save Failed', res.message);
      }
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to save video.');
    } finally {
      setIsSaving(false);
    }
  };

  const windowDim = Dimensions.get('window');
  const videoHeight = Math.min(windowDim.height * 0.65, 450);

  return (
    <View style={styles.backdrop}>
      {/* Top Header Bar */}
      <View
        style={[
          styles.headerBar,
          {
            paddingTop: Math.max(insets.top, Platform.OS === 'android' ? 24 : 16) + 8,
          },
        ]}
      >
        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Video
          </Text>
        </View>

        <Pressable
          onPress={onClose}
          hitSlop={14}
          style={styles.closeBtn}
          accessibilityLabel="Close video viewer"
        >
          <Ionicons name="close" size={22} color={colors.white} />
        </Pressable>
      </View>

      {/* Video Content */}
      <View style={styles.centerContainer}>
        <View style={[styles.videoCard, { width: windowDim.width - 24, height: videoHeight }]}>
          <VideoView
            style={styles.fullVideo}
            player={player}
            nativeControls
            contentFit="contain"
            fullscreenOptions={{ enable: true }}
            allowsPictureInPicture
          />
        </View>
      </View>

      {/* Bottom Controls Bar */}
      <View
        style={[
          styles.bottomControlsBar,
          {
            paddingBottom: Math.max(insets.bottom, Platform.OS === 'android' ? 24 : 16) + 12,
          },
        ]}
      >
        <Pressable
          onPress={handleSaveVideo}
          disabled={isSaving}
          style={({ pressed }) => [
            styles.saveBtn,
            saveSuccess && styles.saveBtnSuccess,
            pressed && { opacity: 0.8 },
          ]}
        >
          {isSaving ? (
            <ActivityIndicator size="small" color={colors.white} style={{ marginRight: 6 }} />
          ) : (
            <Ionicons
              name={saveSuccess ? 'checkmark-circle' : 'download-outline'}
              size={18}
              color={colors.white}
              style={{ marginRight: 6 }}
            />
          )}
          <Text style={styles.saveBtnText}>
            {saveSuccess ? 'Saved to Gallery' : isSaving ? 'Saving...' : 'Save Video'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export function VideoPlayerModal({
  visible,
  videoUrl,
  title,
  onClose,
}: VideoPlayerModalProps) {
  if (!visible || !videoUrl) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <VideoPlayerContent videoUrl={videoUrl} title={title} onClose={onClose} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.96)',
    justifyContent: 'space-between',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    zIndex: 10,
  },
  headerInfo: {
    flex: 1,
    marginRight: 16,
  },
  headerTitle: {
    fontSize: 18,
    color: colors.white,
    fontWeight: '600',
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoCard: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: colors.black,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  fullVideo: {
    width: '100%',
    height: '100%',
  },
  bottomControlsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    zIndex: 10,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.blue[600],
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 24,
    shadowColor: colors.blue[600],
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  saveBtnSuccess: {
    backgroundColor: colors.green[600],
  },
  saveBtnText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
});

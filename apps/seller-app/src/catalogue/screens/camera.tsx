import {
  StackActions,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PRODUCT_IMAGES_MAX } from '@lytronix/validators/common';
import { useHub, type RootParams } from '../../hub/hub-context';
import { allows } from '../../hub/rules';
import { Bar, Btn, Icon, IconButton, T } from '../../hub/ui/kit';
import { color } from '../../ui/theme';
import type { SharedItem } from '../rules';
import { cw } from '../words';
import { NoPermission } from './product-form';

type Nav = NavigationProp<RootParams>;

/**
 * D-06: the camera first. Each shot is a design (named later); the gallery adds more, a video among them going to the
 * video slot; পরের ধাপ opens the form with them. The camera is asked for here, on the tap that opened it, never
 * before; refused, the gallery still works.
 */
export function CameraScreen(): React.JSX.Element {
  const hub = useHub();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParams, 'Camera'>>();
  const [permission, ask] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [shots, setShots] = useState<SharedItem[]>([]);
  const [facing, setFacing] = useState<CameraType>('back');
  const [torch, setTorch] = useState(false);
  const [taking, setTaking] = useState(false);
  const manage = allows(hub.viewer, 'products:manage');

  useEffect(() => {
    if (manage && permission && !permission.granted && permission.canAskAgain) void ask();
  }, [manage, permission, ask]);

  if (!manage) {
    return (
      <NoPermission
        onOk={() => {
          navigation.goBack();
        }}
      />
    );
  }

  const room = PRODUCT_IMAGES_MAX - shots.filter((shot) => shot.mime.startsWith('image/')).length;
  const next = (): void => {
    navigation.dispatch(
      StackActions.replace('ProductForm', {
        photos: shots,
        from: 'camera',
        at: Date.now(),
        ...(route.params?.categoryId ? { categoryId: route.params.categoryId } : {}),
      }),
    );
  };
  const take = (): void => {
    if (taking || room <= 0 || !camera.current) return;
    setTaking(true);
    camera.current
      .takePictureAsync({ quality: 0.85 })
      .then((picture) => {
        setShots((before) => [...before, { uri: picture.uri, mime: 'image/jpeg' }]);
      })
      .catch(() => undefined)
      .finally(() => {
        setTaking(false);
      });
  };
  const pick = (): void => {
    void ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      selectionLimit: Math.max(1, room),
      quality: 0.9,
    }).then((answer) => {
      if (answer.canceled) return;
      setShots((before) => [
        ...before,
        ...answer.assets.map((asset) => ({
          uri: asset.uri,
          mime: asset.mimeType ?? (asset.type === 'video' ? 'video/mp4' : 'image/jpeg'),
        })),
      ]);
    });
  };

  const granted = permission?.granted === true;
  return (
    <CameraBody
      viewfinder={
        granted ? (
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing={facing}
            enableTorch={torch}
          />
        ) : permission ? (
          <View style={styles.ask}>
            <T size={15} color="#fff" style={{ textAlign: 'center' }}>
              {cw('cameraAsk')}
            </T>
            <Btn
              label={permission.canAskAgain ? cw('cameraAllow') : cw('cameraSettings')}
              tone="tonal"
              onPress={() => {
                if (permission.canAskAgain) void ask();
                else void Linking.openSettings();
              }}
            />
          </View>
        ) : null
      }
      shots={shots}
      torch={torch}
      onClose={() => {
        navigation.goBack();
      }}
      onTorch={() => {
        setTorch((on) => !on);
      }}
      onShutter={take}
      onGallery={pick}
      onFlip={() => {
        setFacing((side) => (side === 'back' ? 'front' : 'back'));
      }}
      onDrop={(at) => {
        setShots((before) => before.filter((_, index) => index !== at));
      }}
      onNext={next}
    />
  );
}

/** D-06 as drawn: the viewfinder, the tip, the shots so far numbered, the shutter between gallery and flip, next. */
export function CameraBody(props: {
  viewfinder: React.ReactNode;
  shots: readonly { uri: string; mime: string }[];
  torch: boolean;
  onClose: () => void;
  onTorch: () => void;
  onShutter: () => void;
  onGallery: () => void;
  onFlip: () => void;
  onDrop: (at: number) => void;
  onNext: () => void;
  /** The preview build draws the shots as grey tiles. */
  thumbs?: (index: number) => React.ReactNode;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const photos = props.shots.filter((shot) => shot.mime.startsWith('image/')).length;
  // The panel stands on the screen's foot, as the sketch's 240 (its 20 of gesture area included); the tip 80 over it.
  const panel = 220 + insets.bottom;
  return (
    <View style={styles.screen}>
      <Bar light />
      <View style={[styles.finder, { bottom: panel }]}>{props.viewfinder}</View>
      <View style={[styles.top, { top: insets.top + 4 }]}>
        <IconButton icon="close" label="close" tint="#fff" onPress={props.onClose} />
        <View style={{ flex: 1 }} />
        <IconButton
          icon="flashOn"
          label={cw('flash')}
          tint={props.torch ? color.accent : '#fff'}
          onPress={props.onTorch}
        />
      </View>
      <View style={[styles.tip, { bottom: panel + 49 }]}>
        <T size={13} color="#fff" style={{ textAlign: 'center' }}>
          {cw('cameraTip')}
        </T>
      </View>
      <View style={[styles.panel, { height: panel, paddingBottom: insets.bottom }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.shotRow}
          contentContainerStyle={styles.shots}
        >
          {props.shots.map((shot, index) => (
            <Pressable
              key={`${shot.uri}-${String(index)}`}
              accessibilityLabel={cw('photoRemove')}
              onLongPress={() => {
                props.onDrop(index);
              }}
              style={styles.shot}
            >
              {props.thumbs ? (
                props.thumbs(index)
              ) : (
                <ShotThumb uri={shot.uri} video={!shot.mime.startsWith('image/')} />
              )}
              <View style={styles.badge}>
                <T
                  size={11}
                  weight={700}
                  color={color.onAccent}
                  line={1.8}
                  style={{ fontFamily: 'sans-serif', fontWeight: '700' }}
                >
                  {String(index + 1)}
                </T>
              </View>
            </Pressable>
          ))}
        </ScrollView>
        <View style={styles.controls}>
          <IconButton icon="image" label={cw('gallery')} tint="#fff" onPress={props.onGallery} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={cw('shutter')}
            onPress={props.onShutter}
            style={styles.shutter}
          />
          <IconButton icon="flip" label={cw('flip')} tint="#fff" onPress={props.onFlip} />
        </View>
        <Btn
          label={photos > 0 ? cw('nextStep', { n: photos }) : cw('nextNoPhoto')}
          style={{ paddingHorizontal: 26 }}
          onPress={props.onNext}
        />
      </View>
    </View>
  );
}

function ShotThumb(props: { uri: string; video: boolean }): React.JSX.Element {
  return (
    <View style={styles.thumbBox}>
      {props.video ? <Icon name="play" size={24} color="#fff" /> : <ImageThumb uri={props.uri} />}
    </View>
  );
}

/** A shot's tile as the preview build draws it: the sketch's grey photo. */
export function GreyShot(): React.JSX.Element {
  return <View style={[styles.thumbBox, { backgroundColor: color.surfaceContainer }]} />;
}

function ImageThumb(props: { uri: string }): React.JSX.Element {
  return <Image source={{ uri: props.uri }} style={{ width: 52, height: 52, borderRadius: 10 }} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  finder: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  top: { position: 'absolute', left: 4, right: 4, flexDirection: 'row' },
  tip: {
    position: 'absolute',
    left: 16,
    right: 16,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 12,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#000',
    alignItems: 'center',
    gap: 14,
    paddingTop: 16,
  },
  // The shots' white ring sits outside each 52 dp photo, as the sketch's box-shadow does; the badges over it.
  shotRow: { flexGrow: 0, height: 62, marginTop: -8, marginBottom: -2 },
  shots: { gap: 8, paddingTop: 8, paddingHorizontal: 8 },
  shot: {
    width: 56,
    height: 56,
    margin: -2,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#fff',
  },
  thumbBox: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: '#333',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -6,
    zIndex: 2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: color.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 44 },
  shutter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 5,
    borderColor: '#fff',
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  ask: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingHorizontal: 32,
    backgroundColor: '#111',
  },
});

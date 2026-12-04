import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";

/**
 * A photo turned `turns` quarter turns clockwise, filling a box that already
 * has the turned photo's shape (for odd turns the image is laid out with
 * width and height swapped, then rotated about its centre).
 */
export function TurnedImage(props: {
  uri: string;
  turns: number;
  width: number;
  height: number;
  onLoad?: () => void;
}) {
  const t = ((props.turns % 4) + 4) % 4;
  const odd = t % 2 === 1;
  const w = odd ? props.height : props.width;
  const h = odd ? props.width : props.height;
  return (
    <View style={[styles.box, { width: props.width, height: props.height }]}>
      <Image
        source={{ uri: props.uri }}
        contentFit="fill"
        onLoad={props.onLoad}
        onError={props.onLoad}
        style={{
          position: "absolute",
          width: w,
          height: h,
          left: (props.width - w) / 2,
          top: (props.height - h) / 2,
          transform: [{ rotate: `${t * 90}deg` }],
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({ box: { overflow: "hidden" } });

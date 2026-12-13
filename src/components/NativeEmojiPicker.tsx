import React from 'react';
import EmojiPicker, {
  EmojiStyle,
  SuggestionMode,
  Theme,
  type EmojiClickData,
} from 'emoji-picker-react';

interface NativeEmojiPickerProps {
  isDark: boolean;
  onSelect: (emoji: string) => void;
  height?: number;
}

const NativeEmojiPicker: React.FC<NativeEmojiPickerProps> = ({
  isDark,
  onSelect,
  height = 320,
}) => {
  const handleEmojiClick = (data: EmojiClickData) => {
    if (data.emoji) {
      onSelect(data.emoji);
    }
  };

  return (
    <div className="stakd-emoji-picker w-full max-w-full overflow-hidden rounded-xl">
      <EmojiPicker
        onEmojiClick={handleEmojiClick}
        emojiStyle={EmojiStyle.NATIVE}
        theme={isDark ? Theme.DARK : Theme.LIGHT}
        suggestedEmojisMode={SuggestionMode.FREQUENT}
        searchPlaceholder="Search emojis..."
        autoFocusSearch={false}
        lazyLoadEmojis={true}
        skinTonesDisabled={true}
        previewConfig={{showPreview: false}}
        width="100%"
        height={height}
      />
    </div>
  );
};

export default NativeEmojiPicker;

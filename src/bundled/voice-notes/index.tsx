// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import { MicrophoneIcon } from "../../shared/design-system/icons";
import type { PluginModule } from "../../plugins/api";
import { VoiceCapture } from "./VoiceCapture";
import { VoiceNoteCard } from "./VoiceNoteCard";
import { isVoiceNoteAttachment } from "./audio";
import { IconButton } from "../../shared/design-system/ui/IconButton";

export const inject = ["conversation"];
export const apply: PluginModule["apply"] = (ctx) => {
  ctx.conversation.registerTool({
    id: "recorder",
    get title() { return uiT("Voice Notes"); },
    order: 10,
    component: ({ session, disabled, capture, focus }) =>
      session.attachments && capture ? (
        <IconButton
          type="button"
          size="sm"
          aria-label={uiT("Record voice note")}
          title={uiT("Record voice note")}
          disabled={disabled}
          onClick={() =>
            capture(({ accept, cancel }) => (
              <VoiceCapture
                accept={(recording) => {
                  const accepted = accept(recording);
                  if (accepted) focus();
                  return accepted;
                }}
                cancel={() => {
                  cancel();
                  focus();
                }}
              />
            ))
          }
          icon={<MicrophoneIcon size={16} aria-hidden="true" />}
        />
      ) : null,
  });
  ctx.conversation.registerAttachment({
    id: "player",
    get title() { return uiT("Voice note"); },
    matches: (attachment) =>
      attachment.voiceNote === true ||
      isVoiceNoteAttachment({
        m: attachment.mime ?? "",
        filename: attachment.name ?? "",
      }),
    component: ({ attachment, source, onRemove }) => (
      <VoiceNoteCard
        source={source}
        downloadName={attachment.name ?? ""}
        {...(attachment.duration === undefined
          ? {}
          : { duration: attachment.duration })}
        {...(attachment.waveform ? { waveform: attachment.waveform } : {})}
        {...(onRemove ? { onRemove } : {})}
      />
    ),
  });
};

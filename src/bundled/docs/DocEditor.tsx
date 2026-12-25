// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { useUiLanguage, uiT } from "../../shared/i18n/uiTranslation";
import type {
  DocumentEditorHandle,
  DocumentEditorProps,
} from "../../plugins/author";
import { MAX_DOC_BYTES } from "./model";
import { useDocsUi } from "./ui";

export type DocEditorHandle = DocumentEditorHandle;
export function DocEditor(props: Omit<DocumentEditorProps, "maxLength">) {
  useUiLanguage();

  const Editor = useDocsUi().conversation.DocumentEditor;
  return (
    <Editor
      {...props}
      maxLength={MAX_DOC_BYTES}
      label={uiT("Doc body")}
      placeholder={uiT("Write your doc…")}
    />
  );
}

// Modified by dalsoop for the unofficial Buzz KO port; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import { Component, type ComponentProps, type ReactNode } from "react";
import { SidebarFrame } from "./SidebarFrame";
import { SidebarList } from "./SidebarList";
import { Button } from "../../shared/design-system/ui/Button";

export class SidebarBoundary extends Component<
  Pick<ComponentProps<typeof SidebarFrame>, "header" | "panelId"> & {
    children: ReactNode;
  },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="shell-sidebar-default">
        <SidebarFrame
          label={uiT("Sidebar")}
          header={this.props.header}
          panelId={this.props.panelId}
        >
          <SidebarList>
            <p role="alert">{uiT("Conversations couldn’t open.")}</p>
            <Button onClick={() => this.setState({ failed: false })}>{uiT("Retry sidebar")}</Button>
          </SidebarList>
        </SidebarFrame>
      </div>
    ) : (
      this.props.children
    );
  }
}

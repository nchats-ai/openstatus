/** @jsxRuntime automatic @jsxImportSource react */

import { Hr, Text } from "react-email";

import { emailSetting } from "../../src/settings";
import { colors } from "./styles";

export function Signature() {
  return (
    <>
      <Hr style={{ margin: "28px 0 20px", borderColor: colors.border }} />
      <Text
        style={{
          margin: 0,
          fontSize: "15px",
          lineHeight: "22px",
          color: colors.body,
        }}
      >
        {emailSetting("EMAIL_FOOTER_NAME")}
      </Text>
    </>
  );
}

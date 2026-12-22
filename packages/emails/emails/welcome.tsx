/** @jsxRuntime automatic @jsxImportSource react */

import { Link, Text } from "react-email";

import { dashboardUrl } from "../src/settings";
import { Footer } from "./_components/footer";
import { Heading } from "./_components/heading";
import { Layout } from "./_components/layout";
import { Signature } from "./_components/signature";
import { Steps } from "./_components/steps";
import { styles } from "./_components/styles";

const REF = "ref=email-onboarding";

const WelcomeEmail = () => {
  const links = [
    {
      label: "Agents",
      href: dashboardUrl(`/agents?${REF}`),
      description:
        "manage incidents from Slack, your editor via MCP, or the CLI.",
    },
  ];
  return (
    <Layout
      preview="Where to start"
      pill={{ tone: "neutral", label: "Welcome" }}
      footer={
        <Footer reason="You get this because you signed up for openstatus." />
      }
    >
      <Heading title="Welcome to openstatus">
        Thanks for signing up. A few places worth knowing about while you get
        set up.
      </Heading>
      <Steps
        label="Links"
        variant="dashed"
        items={links.map((l) => (
          <>
            <Link href={l.href} style={styles.link}>
              {l.label}
            </Link>
            {": "}
            {l.description}
          </>
        ))}
      />
      <Text style={{ ...styles.text, margin: 0 }}>
        Hit reply if you get stuck. I read every response.
      </Text>
      <Signature />
    </Layout>
  );
};

export default WelcomeEmail;

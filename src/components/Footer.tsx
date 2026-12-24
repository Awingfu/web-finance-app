import { SocialIcon } from "react-social-icons";
import styles from "../../styles/Layout.module.scss";

const Footer = () => {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <p>Created by: Adam Lui</p>
        <SocialIcon
          url="https://github.com/Awingfu/web-finance-app"
          label="Source code on GitHub"
          bgColor="transparent"
          fgColor="currentColor"
          target="_blank"
          rel="noreferrer noopener"
        />
      </div>
    </footer>
  );
};

export default Footer;

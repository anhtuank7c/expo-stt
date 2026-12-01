import { type ConfigPlugin, createRunOncePlugin, withInfoPlist } from 'expo/config-plugins';

const pkg = require('../../package.json') as { name: string; version: string };

export type Props = {
  /** iOS microphone prompt. `false` removes the key, for apps that manage it themselves. */
  microphonePermission?: string | false;
  /** iOS speech recognition prompt. `false` removes the key. */
  speechRecognitionPermission?: string | false;
};

type InfoPlist = Record<string, any>;

function setUsage(
  infoPlist: InfoPlist,
  key: string,
  value: string | false | undefined,
  fallback: string
) {
  if (value === false) {
    delete infoPlist[key];
  } else {
    infoPlist[key] = value || infoPlist[key] || fallback;
  }
}

export function setSpeechRecognitionInfoPlist(infoPlist: InfoPlist, props: Props): InfoPlist {
  setUsage(
    infoPlist,
    'NSMicrophoneUsageDescription',
    props.microphonePermission,
    'Allow $(PRODUCT_NAME) to access your microphone'
  );
  setUsage(
    infoPlist,
    'NSSpeechRecognitionUsageDescription',
    props.speechRecognitionPermission,
    'Allow $(PRODUCT_NAME) to use speech recognition'
  );
  return infoPlist;
}

// Android needs no plugin: the permission and package query are in the library's own manifest.
const withSpeechRecognition: ConfigPlugin<Props | void> = (config, props) =>
  withInfoPlist(config, (mod) => {
    setSpeechRecognitionInfoPlist(mod.modResults, props ?? {});
    return mod;
  });

export default createRunOncePlugin(withSpeechRecognition, pkg.name, pkg.version);

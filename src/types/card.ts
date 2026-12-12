export interface BusinessCardProfile {
  id: string;
  brandName: string;
  studioName: string;
  tagline: string;
  phone: string;
  email: string;
  website: string;
  hexBackgroundColor: string;
  frontCardAsset: string;
  backCardAsset: string;
  walletLogoAsset: string;
  walletHeroAsset: string;
  walletFrontAsset: string;
  walletBackAsset: string;
}

export interface GoogleWalletGenericPassObject {
  id: string;
  classId: string;
  state: 'ACTIVE';
  genericType: 'GENERIC_TYPE_UNSPECIFIED';
  hexBackgroundColor: string;
  logo?: {
    sourceUri: {
      uri: string;
    };
    contentDescription: {
      defaultValue: {
        language: string;
        value: string;
      };
    };
  };
  heroImage?: {
    sourceUri: {
      uri: string;
    };
    contentDescription: {
      defaultValue: {
        language: string;
        value: string;
      };
    };
  };
  cardTitle: {
    defaultValue: {
      language: string;
      value: string;
    };
  };
  header: {
    defaultValue: {
      language: string;
      value: string;
    };
  };
  subheader?: {
    defaultValue: {
      language: string;
      value: string;
    };
  };
  barcode?: {
    type: 'QR_CODE';
    value: string;
    alternateText?: string;
  };
  textModulesData: Array<{
    id: string;
    header: string;
    body: string;
  }>;
  imageModulesData?: Array<{
    id: string;
    mainImage: {
      sourceUri: {
        uri: string;
      };
      contentDescription: {
        defaultValue: {
          language: string;
          value: string;
        };
      };
    };
  }>;
  linksModuleData: {
    uris: Array<{
      id: string;
      uri: string;
      description: string;
    }>;
  };
}

export interface WalletPassApiResponse {
  ready: boolean;
  saveUrl: string | null;
}

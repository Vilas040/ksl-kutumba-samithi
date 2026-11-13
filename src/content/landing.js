// Clean, minimal wording and static showcase assets for the Landing Page.

export const LANDING_CONTENT = {
  centerPill: {
    kannadaTitle: 'ಕುಮಾರಸ್ವಾಮಿ ಲೇಔಟ್ ಕುಟುಂಬ ಸಮಿತಿ',
  },

  exclusivity: {
    badge: 'Invite-only · Selected few',
    headline: 'A private corner built strictly for selected friends.',
    detail:
      'Approved members unlock the full private hub — guests can sign in as a visitor to browse photo posts.',
  },

  cta: {
    primaryLabel: "I'm a member",
    visitorLabel: "I'm a visitor",
    otpNote: 'Posts open after login · Email one-time code',
    browsePostsLabel: 'View posts',
    browseMembersLabel: 'Members',
    signOutLabel: 'Log out',
    signingOutLabel: 'Logging out...',
    signedInPrefix: 'Hey,',
  },

  // 14 symmetric geodesic sphere tiles (4 upper + 6 equator + 4 lower)
  samplePhotos: [
    // Upper latitude (+42 deg, 4 tiles @ 90 deg spacing)
    { id: 's01', src: '/samples/01.svg', alt: 'Filter Kaapi morning', theta: 45, phi: 42 },
    { id: 's02', src: '/samples/02.svg', alt: 'Nandi Dawn ride', theta: 135, phi: 42 },
    { id: 's03', src: '/samples/03.svg', alt: 'Dose at 8 AM', theta: 225, phi: 42 },
    { id: 's04', src: '/samples/04.svg', alt: 'Cubbon Park walk', theta: 315, phi: 42 },

    // Equatorial latitude (0 deg, 6 tiles @ 60 deg spacing)
    { id: 's05', src: '/samples/05.svg', alt: 'Last metro ride', theta: 0, phi: 0 },
    { id: 's06', src: '/samples/06.svg', alt: 'Auto nights', theta: 60, phi: 0 },
    { id: 's07', src: '/samples/07.svg', alt: 'Bengaluru monsoon', theta: 120, phi: 0 },
    { id: 's08', src: '/samples/08.svg', alt: 'Sunday turf match', theta: 180, phi: 0 },
    { id: 's09', src: '/samples/09.svg', alt: 'Candid reel', theta: 240, phi: 0 },
    { id: 's10', src: '/samples/10.svg', alt: 'KSL 14th Cross', theta: 300, phi: 0 },

    // Lower latitude (-42 deg, 4 tiles @ 90 deg spacing offset)
    { id: 's11', src: '/samples/11.svg', alt: 'Weekend road trip', theta: 0, phi: -42 },
    { id: 's12', src: '/samples/12.svg', alt: 'Zero drama splits', theta: 90, phi: -42 },
    { id: 's13', src: '/samples/13.svg', alt: 'Sunset hangout spot', theta: 180, phi: -42 },
    { id: 's14', src: '/samples/14.svg', alt: 'Circle evening lights', theta: 270, phi: -42 },
  ],

  amongMembers: {
    eyebrow: 'Among our members',
    heading: 'The Kutumba Circle',
    names: [
      'Vilas',
      'Krithik',
      'Rohan',
      'Aditi',
      'Karthik',
      'Sneha',
      'Pranav',
      'Megha',
      'Arjun',
      'Divya',
      'Vikram',
      'Ananya',
    ],
  },

  footer: {
    title: 'Kumaraswamy Layout Kutumba Samithi',
    note: 'Bengaluru',
  },
};

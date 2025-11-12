import * as React from "react";
import { SVGProps } from "react";

export const LinkedinLogoIcon = (props: SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={32}
    height={32}
    viewBox="0 0 24 24"
    fill="currentColor"
    {...props}
  >
    <path d="M19 0h-14c-2.76 0-5 2.24-5 5v14c0 
             2.76 2.24 5 5 5h14c2.76 0 5-2.24 
             5-5v-14c0-2.76-2.24-5-5-5zm-11 
             19h-3v-10h3v10zm-1.5-11.27c-.97 
             0-1.75-.79-1.75-1.76s.78-1.75 
             1.75-1.75 1.75.78 
             1.75 1.75-.78 1.76-1.75 1.76zm13.5 
             11.27h-3v-5.6c0-1.34-.03-3.07-1.87-3.07-1.87 
             0-2.16 1.46-2.16 2.96v5.71h-3v-10h2.89v1.36h.04c.4-.76 
             1.38-1.55 2.84-1.55 3.04 0 3.6 2 
             3.6 4.59v5.6z" />
  </svg>
);

export default LinkedinLogoIcon;

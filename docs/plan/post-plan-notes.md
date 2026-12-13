# Post Plan Notes

After I finish initial development, I'm going to do the following that I notice while testing and developing (b/c later steps my resolve these):

- player character should not be able to move through trees and lamps (which means place trees carefully)
- interaction w/ snow, bramble, and lamp should work as follows:
    - click object (to select)
    - game UI shows available spaces around it where player must stand to interact
    - player must click to move to one of those spots
    - player can never stand _in_ spot while object exists (i.e. before cleared)
    - selected object brightens or slightly glows (shows interactive state)
    - while selected and player standing in interactive space, only then can object be interacted with
    - cleared spaces are now traversable
- add gentle snow fall (might be part of later plan)

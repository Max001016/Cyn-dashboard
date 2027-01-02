"""The boxes in Base start folded. Tests about what is inside them open them first."""
def open_boxes(ctx):
  ctx.add_init_script("try{localStorage.getItem('jarvis_open_boxes')??localStorage.setItem('jarvis_open_boxes','core,key,voice,hearing,ai,photo')}catch(_){}")
